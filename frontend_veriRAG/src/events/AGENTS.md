# Run Event Frontend AGENTS.md

This document applies to `frontend/src/events/`，Inherit Roots with `frontend/AGENTS.md`。The real source of the agreement is... `../../../contracts/run_event_v1.json`，Generating type is in `../types/generated/run-event-v1.ts`，Ban hand-to-manufacturing type。

## Module responsibilities

- `runEventStream.ts`：Parsing SSE frame、Authentication Event v1 envelope、Create/Restore connection, maintain continuity cursor、Handle retracable break。
- `runEventReducer.ts`：Make one certified, continuous, one-for-one. Run/Thread It is... Event Specific projection to `RunEventState`。
- `*.spec.ts`：Lock parser、Reconnect、sequence、Final、HITL、Tool/Retrieval timeline And public error syntax。

Stream Responsible transport；Reducer Projection in the area of responsibility；Store Responsible for requests/Connect to life cycle. Do not merge the three into a variable object that is difficult to test。

## Envelope with SSE Parsing

Event v1 Must Contain：`schema_version=1`、Positive integer `sequence`、Non-empt `event_id/run_id/type/timestamp`、Legal `thread_id` and object `data`。

- CRLF/CR After formalizing, line by line. frame；Merge Multiple `data:` I'll see you later. JSON parse。
- Missing field, illegal type、JSON Damage、Run/Thread Not matching or sequence gap Yes. `STREAM_PROTOCOL_ERROR`。
- Repeat/Old sequence Neglectable;no duplicate projection。
- Unknown Event **type** In the known schema version Recorded in `unknownEventTypes`，Do not speculate about state change。
- Unknown schema version No forward guess. Must. fail-closed And wait Contract Upgrade。

## Cursor Connections

- `lastSequence` Only `onEvent` Advances after successful return；callback/reducer You cannot swallow and push when you throw it wrong. cursor。
- Request `Last-Event-ID` From the end of success sequence Replay。
- Receive `n+2` And it is missing. `n+1` , the current connection is suspended from `n` Reconnection; cannot put state Tags gap Follow-up consumption after that.。
- There is a ceiling for evasiveness and respect for disclosure `Retry-After`；Abort Stop waiting.。
- Service End in terminal/pause Close Before stream is retried off stream; retryable Direct dissemination of public error。
- Reader cancel Yes. best effort，Just stop observing; notes and naming do not imply that it cancels the backend Run。

## Reducer No Variable

- Event It must belong to state It is... `runId/threadId`，and `sequence == lastSequence + 1`。
- Reducer Maintain certainty for the same input, not read time, network, global Store or DOM。
- terminal Event Settings `terminalSequence` And then all follow-up was rejected. Event，Including late arrival. delta。
- `message.delta` Append Streaming Only；`message.completed` Set Text、Message Status and disclosure RAG Trace。
- Run terminal with Message terminal Separated; do not falsify another at the front end because of one of the missing。
- `hitl.required` Save token/checkpoint/prompt/options ♪ And enter ♪ `waiting_input`；`hitl.resumed` Restore Same state。
- Tool timeline To stabilize. `tool_call_id` Prioritisation；Artifact Here. `artifact_id` Go on, get heavy.。
- Rerank fallback Yes. warning，Not the whole thing. Run Tags failed；Tool denied/failed Reservations typed error。
- `activeDurationMs` Only cumulative authority running compartments;not valid/Backwards timestamp Do not generate negative numbers。

## Contract Change Process

1. Modify `../../../contracts/run_event_v1.json`，Compatibility destroys new versions rather than changes in place v1。
2. Run in the warehouse root `uv run python scripts/generate_contract_types.py`。
3. Update stream parser、reducer、Store/Component & Backend Event producer。
4. Run generation check, backend contract Testing and：

```bash
cd frontend
npm run test:unit -- src/events/runEventStream.spec.ts
npm run test:unit -- src/events/runEventReducer.spec.ts
npm run typecheck
```

If npm script Not accepted for file upload, use current item Vitest Command Runs Correspond spec；Do not change. package script Just one order to settle.。

## It is gonna be the scenery.

- SSE frame Anytime. chunk Boundary Split；CRLF、More data line、Bad JSON。
- Create stream response header missing/Illegal。
- Repeat Event、Run/Thread Serial、sequence gap、Replay After Reconnecting。
- `onEvent` When the error is dropped cursor No advance.。
- abort、retryable/non-retryable Close、Retry-After。
- message delta/completed、Run completed/failed/cancelled Group order。
- HITL required/resumed、cancelling warning。
- Rerank warning、Tool denied/failed、Artifact Go on, get heavy.、unknown type。
- terminal Later late. Event Rejected。

## Code Review Rules

### Let's go first. cursor Post Projection

- Stop in reducer/callback Update before success cursor。
  Secure path: Call first `onEvent`，Atom Update After Success sequence；The failure brings the same reconnection. Event。

### Gaps continue to be consumed

- Stop Tags `hasGap` I am still accepting higher. sequence。
  Secure path: Close immediately and continue from the last cursor Add。

### Breaking the flow is final.

- Stop it! reader EOF、Abort Or the component unmounted map completed/cancelled。
  Secure Path: Only by terminal Event Set.；transport State Saves Individually。

### Event data Unverified direct access UI

- - Stop it. - Yeah. `data` It is a broad assertion. raw object/HTML/Error Body。
  Safe path: secure extractor、Open error regularization and component layer cleaning。
