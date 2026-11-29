from __future__ import annotations
import asyncio
from uuid import uuid4

import anyio
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from langchain_core.messages import AIMessage, HumanMessage
from starlette.concurrency import run_in_threadpool

from app.agent.runtime import AgentRuntimeInput
from app.capabilities.control_service import capability_control_service
from app.core.errors import public_error_from_exception
from app.core.settings import get_settings
from app.db.models import User
from app.events import RunEventType as E, new_run_event  # contract only
from app.events.sse import format_sse_event  # formatter only
from app.infra.auth import get_current_user
from app.model_control import ModelRole, model_control_service
from app.runs.request_context import RunRequestContext
from app.schemas.runs import RunCreateRequest
from app.threads.contracts import ThreadId
from app.threads.repository import MessageAppend, thread_repository
from app.tools.knowledge import make_search_knowledge_base

chatRou = APIRouter(prefix="/v1", tags=["chat"])
_SLOTS = asyncio.Semaphore(get_settings().worker.max_concurrent_runs)

_TOOL = {
    "tool.started": E.TOOL_STARTED,
    "tool.completed": E.TOOL_COMPLETED,
    "tool.failed": E.TOOL_FAILED,
    "tool.denied": E.TOOL_DENIED,
}
_WARN = {
    "context.trimmed",
    "model.failed",
    "terminal.fallback",
    "tool.loop_blocked",
    "web.source_citation_rejected",
    "web.context_rejected",
}
_FIELDS = (
    "tool_name",
    "tool_call_id",
    "error_code",
    "duration_ms",
    "result_size",
    "retryable",
)


def _history(username, thread_id, limit=20):
    rows = (
        thread_repository.list_messages_before(
            username, thread_id, before=None, limit=limit
        )
        or []
    )
    msgs = []
    for r in reversed(rows):  # newest-first -> chronological
        if r.status != "completed" or not r.content:
            continue
        msgs.append(
            HumanMessage(content=r.content)
            if r.role == "human"
            else AIMessage(content=r.content)
        )
    return msgs


@chatRou.post("/threads/{thread_id}/chat/stream")
async def chat_stream(
    thread_id: ThreadId, body: RunCreateRequest, user: User = Depends(get_current_user)
):
    text, run_id = body.message.strip(), f"run_{uuid4().hex}"
    history = await run_in_threadpool(_history, user.username, thread_id)
    await run_in_threadpool(
        thread_repository.create_thread,
        username=user.username,
        thread_id=thread_id,
        title=" ".join(text.split())[:16] or "新会话",
    )
    user_msg = await run_in_threadpool(
        thread_repository.append_message,
        user.username,
        thread_id,
        MessageAppend(
            role="human", content=text, client_message_id=body.idempotency_key
        ),
        expected_version=body.expected_thread_version,
    )  # verify the "human" role string
    ai_msg = await run_in_threadpool(
        thread_repository.append_message,
        user.username,
        thread_id,
        MessageAppend(
            role="ai",
            content="",
            status="streaming",
            client_message_id=f"{run_id}:assistant",
        ),
    )
    summary = await run_in_threadpool(
        thread_repository.get_thread_summary, user.username, thread_id
    )
    return StreamingResponse(
        _events(user, thread_id, run_id, text, history, user_msg, ai_msg),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "X-Accel-Buffering": "no",
            "X-Run-ID": run_id,
            "X-Thread-Version": str(summary.version),
        },
    )


async def _events(user, thread_id, run_id, text, history, user_msg, ai_msg):
    n = 0

    def sse(type_, data):
        nonlocal n
        n += 1
        return format_sse_event(
            new_run_event(
                sequence=n,
                run_id=run_id,
                thread_id=thread_id,
                event_type=type_,
                data=data,
            )
        )

    out, rag_q, trace_q = asyncio.Queue(), asyncio.Queue(), asyncio.Queue()
    snapshot = model_control_service.runtime_snapshot(
        required_roles=frozenset({ModelRole.ANSWER})
    )
    tenant = get_settings().app.default_tenant_id
    ctx = RunRequestContext.for_stream(
        user_id=user.username,
        thread_id=thread_id,
        output_queue=rag_q,
        model_snapshot=snapshot,
        tenant_id=tenant,
    )
    finalized = False

    async def finalize(status, content="", trace=None):
        nonlocal finalized
        if finalized:
            return
        finalized = True
        await run_in_threadpool(
            thread_repository.finalize_message,
            user.username,
            thread_id,
            ai_msg.id,
            content=content,
            status=status,
            rag_trace=trace,
        )

    async def pump_rag():
        while (item := await rag_q.get()) is not None:
            if item.get("type") == "rag_step":
                await out.put(
                    (
                        E.TOOL_PROGRESS,
                        {
                            "tool_name": "search_knowledge_base",
                            "step": item.get("step") or {},
                        },
                    )
                )
            elif item.get("type") == "rag_warning":
                await out.put((E.WARNING_CREATED, dict(item.get("warning") or {})))

    async def pump_trace():
        while (item := await trace_q.get()) is not None:
            stage = str(item.get("stage") or "")
            if stage in _TOOL:
                await out.put(
                    (
                        _TOOL[stage],
                        {
                            "stage": stage,
                            **{k: item[k] for k in _FIELDS if item.get(k) is not None},
                        },
                    )
                )
            elif stage in _WARN:
                await out.put(
                    (
                        E.WARNING_CREATED,
                        {
                            **item,
                            "code": item.get("error_code")
                            or stage.upper().replace(".", "_"),
                        },
                    )
                )

    async def run_agent():
        pumps = [asyncio.create_task(pump_rag()), asyncio.create_task(pump_trace())]
        try:
            async with _SLOTS:
                with capability_control_service.acquire_factory() as factory:
                    runtime = factory.create(
                        ctx,
                        user_db_id=user.id,
                        roles=frozenset({user.role}),
                        tenant_id=tenant,
                        run_id=run_id,
                        allowed_tools=factory.tool_ceiling,
                        tool_overrides={
                            "search_knowledge_base": make_search_knowledge_base(ctx)
                        },
                        trace_queue=trace_q,
                        model_snapshot=snapshot,
                    )
                    result = None
                    async for ev in runtime.astream(
                        AgentRuntimeInput(history=history, user_text=text)
                    ):
                        if ev.type == "content" and ev.content:
                            await out.put(
                                (
                                    E.MESSAGE_DELTA,
                                    {"message_id": ai_msg.id, "content": ev.content},
                                )
                            )
                        elif ev.result is not None:
                            result = ev.result
                    return result
        finally:
            rag_q.put_nowait(None)
            trace_q.put_nowait(None)
            await asyncio.gather(*pumps, return_exceptions=True)
            out.put_nowait(None)  # sentinel only after the pumps drain

    sup = asyncio.create_task(run_agent())
    try:
        yield sse(
            E.RUN_CREATED,
            {
                "status": "pending",
                "user_message_id": user_msg.id,
                "assistant_message_id": ai_msg.id,
            },
        )
        yield sse(E.RUN_STARTED, {"status": "running"})
        while (item := await out.get()) is not None:
            yield sse(*item)
        result = await sup  # re-raises agent errors
        await finalize("completed", result.content, result.rag_trace)
        yield sse(
            E.MESSAGE_COMPLETED,
            {
                "message_id": ai_msg.id,
                "content": result.content,
                "status": "completed",
                "rag_trace": result.rag_trace or {},
            },
        )
        yield sse(E.RUN_COMPLETED, {"status": "completed"})
    except Exception as exc:
        err = public_error_from_exception(exc)
        await finalize("failed", err.message)
        yield sse(E.RUN_FAILED, err.contract())
    finally:  # also runs on client disconnect
        sup.cancel()
        with anyio.CancelScope(shield=True):
            await finalize("cancelled")  # no-op if already finalized
            ctx.close()
