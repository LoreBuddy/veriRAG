import { useEffect, useRef, useState } from 'react';
import { getAuthSession, type AuthSession } from '@/auth/session';
import { createThread, getThreadMessages, listThreads } from '@/threads/threadClient';
import { createRun, getRun } from '@/runs/runClient';
import { initialRunEventState, type RunEventState } from '@/events/runEventReducer';
import { createWebResearchMessage } from '@/capabilities/webResearchMessage';
import { createSkillMessage } from '@/capabilities/skillMessage';
import type { CapabilitySkill } from '@/types/capabilities';
import type { ThreadMessage, ThreadSummary } from '@/types/threads';
import type { Message, SelectedMode } from '@/types/app';
import {
    ACTIVE_RUN_STATUSES,
    THINKING_STATUSES,
    replayRunEvents,
    toMessage,
} from '@/features/chat/runReplay';

interface UseChatOptions {
    session: AuthSession | null;
    selectedMode: SelectedMode;
    setSelectedMode: (mode: SelectedMode) => void;
    webResearchSkill: CapabilitySkill | null;
    knowledgeBaseSkill: CapabilitySkill | null;
    /** Fired when a thread has been opened so the shell can close overlays / switch to chat. */
    onThreadOpened?: () => void;
}

const POLL_INTERVAL_MS = 750;
const MESSAGE_PAGE_LIMIT = 200;

export function useChat({
    session,
    selectedMode,
    setSelectedMode,
    webResearchSkill,
    knowledgeBaseSkill,
    onThreadOpened,
}: UseChatOptions) {
    const [threads, setThreads] = useState<ThreadSummary[]>([]);
    const [threadId, setThreadId] = useState('');
    const [messages, setMessages] = useState<Message[]>([]);
    const [runState, setRunState] = useState<RunEventState | null>(null);
    const [eventError, setEventError] = useState('');
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [sendingThreadId, setSendingThreadId] = useState('');
    // Bumped on every thread switch / logout so stale async work can detect it is outdated.
    const threadLoadGeneration = useRef(0);

    const refreshThreads = () =>
        listThreads()
            .then(setThreads)
            .catch(() => undefined);

    useEffect(() => {
        if (session) void refreshThreads();
    }, [session?.username]);

    const reset = () => {
        threadLoadGeneration.current += 1;
        setThreads([]);
        setMessages([]);
        setThreadId('');
        setRunState(null);
        setEventError('');
        setSendingThreadId('');
    };

    const openThread = async (targetThreadId: string) => {
        const currentSession = getAuthSession();
        if (!currentSession) return;
        const generation = ++threadLoadGeneration.current;
        const isStale = () =>
            generation !== threadLoadGeneration.current ||
            getAuthSession()?.username !== currentSession.username;

        setThreadId(targetThreadId);
        setMessages([]);
        setRunState(null);
        setEventError('');
        setSelectedMode(null);
        onThreadOpened?.();

        try {
            const page = await getThreadMessages(targetThreadId, { limit: MESSAGE_PAGE_LIMIT });
            if (isStale()) return;
            const orderedMessages = [...page.messages].sort(
                (left, right) => left.sequence - right.sequence
            );
            setMessages(
                orderedMessages
                    .map(toMessage)
                    .filter((message): message is Message => message !== null)
            );
            const latestAssistant = [...orderedMessages]
                .reverse()
                .find((message) => message.role === 'assistant' && message.run_id);
            if (!latestAssistant?.run_id) return;

            let projection = initialRunEventState(latestAssistant.run_id, targetThreadId);
            setRunState(projection);
            try {
                projection = await replayRunEvents(projection, currentSession.access_token);
                if (isStale()) return;
                setRunState(projection);
                const replayed = projection;
                setMessages((current) =>
                    generation === threadLoadGeneration.current
                        ? current.map((message) =>
                              message.runId === replayed.runId && !message.isUser
                                  ? {
                                        ...message,
                                        runTimeline: replayed.timeline,
                                        runActiveDurationMs: replayed.activeDurationMs,
                                        runActiveStartedAt: replayed.activeStartedAt,
                                    }
                                  : message
                          )
                        : current
                );
            } catch (error: unknown) {
                if (generation === threadLoadGeneration.current) {
                    setEventError(
                        error instanceof Error ? error.message : 'Run TracksFailed to load，Please, later.Retry。'
                    );
                }
            }
        } catch (error: unknown) {
            if (generation === threadLoadGeneration.current) {
                setEventError(
                    error instanceof Error ? error.message : 'HistoryFailed to load，Please, later.Retry。'
                );
            }
        }
    };

    const sendMessage = async () => {
        const text = input.trim();
        if (!text || !session || sending) return;
        let generation = threadLoadGeneration.current;
        const isCurrentThread = () =>
            generation === threadLoadGeneration.current &&
            getAuthSession()?.username === session.username;

        const pendingAssistantId = `a-pending-${Date.now()}`;
        let assistantMessageId = pendingAssistantId;
        let projection: RunEventState | null = null;
        let completedMessage: ThreadMessage | null = null;

        /** Applies a patch to one message, but only while this send is still the current view. */
        const patchMessage = (id: string, patch: (message: Message) => Partial<Message>) =>
            setMessages((current) =>
                isCurrentThread()
                    ? current.map((message) =>
                          message.id === id ? { ...message, ...patch(message) } : message
                      )
                    : current
            );
        const timelineFields = (message: Message): Partial<Message> => ({
            runTimeline: projection?.timeline || message.runTimeline,
            runActiveDurationMs: projection?.activeDurationMs ?? message.runActiveDurationMs,
            runActiveStartedAt: projection?.activeStartedAt ?? message.runActiveStartedAt,
        });
        const fetchAssistantMessage = async (threadIdToRead: string, messageId: ThreadMessage['id']) => {
            const messagePage = await getThreadMessages(threadIdToRead, {
                limit: MESSAGE_PAGE_LIMIT,
            });
            return (
                messagePage.messages.find(
                    (message) => message.id === messageId && message.role === 'assistant'
                ) || null
            );
        };

        const executionMessage =
            selectedMode === 'web-research' && webResearchSkill
                ? createWebResearchMessage(text, webResearchSkill.activation)
                : selectedMode === 'knowledge-base'
                  ? createSkillMessage(text, knowledgeBaseSkill)
                  : text;

        setSending(true);
        setSendingThreadId(threadId);
        setInput('');
        setRunState(null);
        setEventError('');
        setMessages((current) =>
            isCurrentThread()
                ? [
                      ...current,
                      { id: `u-${Date.now()}`, isUser: true, text },
                      {
                          id: pendingAssistantId,
                          isUser: false,
                          text: '',
                          status: 'queued',
                          isThinking: true,
                      },
                  ]
                : current
        );

        try {
            let targetThreadId = threadId;
            if (!targetThreadId) {
                const thread = await createThread();
                if (!isCurrentThread()) return;
                targetThreadId = thread.thread_id;
                generation = ++threadLoadGeneration.current;
                setThreadId(targetThreadId);
                setSendingThreadId(targetThreadId);
                setThreads((current) => [
                    {
                        thread_id: thread.thread_id,
                        title: thread.title || 'New chat',
                        message_count: thread.message_count,
                        updated_at: thread.updated_at,
                        version: thread.version,
                        thread_status: thread.thread_status,
                        active_run_id: thread.active_run_id,
                        active_run_status: thread.active_run_status,
                    },
                    ...current,
                ]);
            }

            if (!isCurrentThread()) return;
            const created = await createRun(
                targetThreadId,
                {
                    message: executionMessage,
                    idempotency_key: globalThis.crypto?.randomUUID?.() || `${Date.now()}`,
                },
                session.access_token
            );
            if (!isCurrentThread()) return;
            let run = created.run;
            assistantMessageId = `a-${run.id}`;
            projection = initialRunEventState(run.id, targetThreadId);
            setRunState(projection);
            patchMessage(pendingAssistantId, () => ({
                id: assistantMessageId,
                runId: run.id,
                status: run.status,
            }));

            const refreshEventProjection = async (runStatus: string) => {
                if (!projection) return;
                try {
                    const nextProjection = await replayRunEvents(projection, session.access_token);
                    projection = nextProjection;
                    if (!isCurrentThread()) return;
                    setRunState(nextProjection);
                    setEventError('');
                    const displayStatus =
                        nextProjection.status === 'idle' ? runStatus : nextProjection.status;
                    patchMessage(assistantMessageId, (message) => ({
                        text: nextProjection.messageText || message.text,
                        status: nextProjection.messageStatus || displayStatus,
                        isThinking:
                            !nextProjection.terminal && THINKING_STATUSES.includes(displayStatus),
                        runTimeline: nextProjection.timeline,
                        runActiveDurationMs: nextProjection.activeDurationMs,
                        runActiveStartedAt: nextProjection.activeStartedAt,
                    }));
                    if (nextProjection.messageStatus === 'completed' && !completedMessage) {
                        const persisted = await fetchAssistantMessage(
                            targetThreadId,
                            run.assistant_message_id
                        );
                        if (!isCurrentThread()) return;
                        completedMessage = persisted;
                        if (persisted) {
                            patchMessage(assistantMessageId, () => ({
                                text: persisted.content,
                                status: persisted.status,
                                isThinking: false,
                                ragTrace: persisted.rag_trace,
                            }));
                        }
                    }
                } catch (error: unknown) {
                    if (!isCurrentThread()) return;
                    setRunState(projection);
                    setEventError(
                        error instanceof Error ? error.message : 'Run TracksFailed to load，Please, later.Retry。'
                    );
                }
            };

            await refreshEventProjection(run.status);
            while (ACTIVE_RUN_STATUSES.includes(run.status)) {
                await new Promise((resolve) => window.setTimeout(resolve, POLL_INTERVAL_MS));
                if (!isCurrentThread()) return;
                run = await getRun(run.id, session.access_token);
                await refreshEventProjection(run.status);
            }
            if (!isCurrentThread()) return;

            if (run.status === 'succeeded') {
                const assistantMessage =
                    completedMessage ||
                    (await fetchAssistantMessage(targetThreadId, run.assistant_message_id));
                if (!isCurrentThread()) return;
                patchMessage(assistantMessageId, (message) => ({
                    text:
                        assistantMessage?.content ||
                        projection?.messageText ||
                        'RunCompleted，But not yet.BackAssistant Content。',
                    status: assistantMessage?.status || 'completed',
                    isThinking: false,
                    ragTrace: assistantMessage?.rag_trace || null,
                    ...timelineFields(message),
                }));
            } else {
                patchMessage(assistantMessageId, (message) => ({
                    text:
                        run.status === 'waiting_input'
                            ? projection?.pendingHitl?.prompt || 'Run is waiting for additional information。'
                            : run.error?.message || 'Run incomplete, reconnect later。',
                    status: run.status,
                    isThinking: false,
                    isHitlRequest: run.status === 'waiting_input',
                    ...timelineFields(message),
                }));
            }
        } catch (error: unknown) {
            patchMessage(assistantMessageId, () => ({
                text: error instanceof Error ? error.message : 'SendFailed，Please, later.Retry',
                status: 'failed',
                isThinking: false,
            }));
        } finally {
            setSending(false);
            setSendingThreadId('');
        }
    };

    return {
        threads,
        threadId,
        messages,
        runState,
        eventError,
        input,
        setInput,
        sending,
        sendingThreadId,
        refreshThreads,
        openThread,
        sendMessage,
        reset,
    };
}

export type Chat = ReturnType<typeof useChat>;
