import { FormEvent, KeyboardEvent, lazy, Suspense, useEffect, useRef, useState } from 'react';
import api, { getPublicError } from '@/utils/api';
import { getSupabaseClient } from '@/auth/supabase';
import {
    clearAuthSession,
    getAuthSession,
    installAuthSession,
    restoreAuthSession,
    revokeRefreshSession,
    subscribeAuthSession,
    type AuthSession,
} from '@/auth/session';
import { createThread, getThreadMessages, listThreads } from '@/threads/threadClient';
import { createRun, getRun, getRunEvents } from '@/runs/runClient';
import { applyRunEvent, initialRunEventState, type RunEventState } from '@/events/runEventReducer';
import { getCapabilityCatalog } from '@/capabilities/capabilityClient';
import { createWebResearchMessage } from '@/capabilities/webResearchMessage';
import { createSkillMessage } from '@/capabilities/skillMessage';
import type {
    CapabilityAvailabilityReason,
    CapabilitySkill,
} from '@/types/capabilities';
import type { ThreadMessage, ThreadSummary } from '@/types/threads';
import type { EvidenceMessage } from '@/components/Chat/LiveEvidencePanel';
import LiveEvidencePanel from '@/components/Chat/LiveEvidencePanel';
import superMewMark from '@/assets/images/supermew-mark.png';
import superMewMascot from '@/assets/images/supermew-mascot.webp';
import emptyHistory from '@/assets/images/empty-history.webp';

const CapabilityAdminPage = lazy(() => import('@/components/Capabilities/CapabilityAdminPage'));
const KnowledgeBasePage = lazy(() => import('@/components/Documents/KnowledgeBasePage'));
const ModelCenterPage = lazy(() => import('@/components/Models/ModelCenterPage'));
const EvaluationsPage = lazy(() => import('@/too/admin/EvaluationsPage'));

type Theme = 'dark' | 'light';
type Nav = 'chat' | 'history' | 'settings' | 'models' | 'capabilities' | 'evaluations';

type Message = EvidenceMessage;

async function replayRunEvents(
    initialState: RunEventState,
    token: string
): Promise<RunEventState> {
    let current = initialState;
    while (true) {
        const response = await getRunEvents(current.runId, token, {
            after: current.lastSequence,
            limit: 1000,
        });
        if (!response.events.length) return current;
        for (const event of response.events) {
            const previousSequence = current.lastSequence;
            current = applyRunEvent(current, event);
            if (event.sequence > previousSequence && current.lastSequence === previousSequence) {
                throw getPublicError({
                    code: 'STREAM_PROTOCOL_ERROR',
                    retryable: true,
                    category: 'stream',
                });
            }
        }
        if (response.events.length < 1000) return current;
    }
}

function toMessage(message: ThreadMessage): Message | null {
    if (message.role === 'system') return null;
    return {
        id: `m-${message.id}`,
        runId: message.run_id || undefined,
        isUser: message.role === 'user',
        text: message.content,
        status: message.status,
        ragTrace: message.rag_trace,
    };
}

export default function App() {
    const [theme, setTheme] = useState<Theme>(localStorage.getItem('supermew-theme') === 'light' ? 'light' : 'dark');
    const [session, setSession] = useState<AuthSession | null>(getAuthSession());
    const [authResolved, setAuthResolved] = useState(false);
    const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [authLoading, setAuthLoading] = useState(false);
    const [authNotice, setAuthNotice] = useState('');
    const [nav, setNav] = useState<Nav>('chat');
    const [threads, setThreads] = useState<ThreadSummary[]>([]);
    const [threadId, setThreadId] = useState('');
    const [messages, setMessages] = useState<Message[]>([]);
    const [runState, setRunState] = useState<RunEventState | null>(null);
    const [eventError, setEventError] = useState('');
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [sendingThreadId, setSendingThreadId] = useState('');
    const [historyOpen, setHistoryOpen] = useState(false);
    const [selectedMode, setSelectedMode] = useState<'web-research' | 'knowledge-base' | null>(null);
    const [webResearchSkill, setWebResearchSkill] = useState<CapabilitySkill | null>(null);
    const [knowledgeBaseSkill, setKnowledgeBaseSkill] = useState<CapabilitySkill | null>(null);
    const [webResearchStatus, setWebResearchStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [webResearchAvailabilityReason, setWebResearchAvailabilityReason] =useState<CapabilityAvailabilityReason>(null);
    const [webResearchError, setWebResearchError] = useState('');
    const threadLoadGeneration = useRef(0);

    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = theme;
        localStorage.setItem('supermew-theme', theme);
    }, [theme]);

    useEffect(() => {
        if (window.location.hash.includes('access_token=')) {
            window.history.replaceState(
                window.history.state,
                '',
                `${window.location.pathname}${window.location.search}`
            );
        }
    }, []);

    useEffect(() => {
        const unsubscribe = subscribeAuthSession(setSession);
        void restoreAuthSession()
            .catch(() => clearAuthSession())
            .finally(() => setAuthResolved(true));
        return unsubscribe;
    }, []);

    useEffect(() => {
        if (session)
            void listThreads()
                .then(setThreads)
                .catch(() => undefined);
    }, [session?.username]);

    useEffect(() => {
        let current = true;
        setSelectedMode(null);
        setWebResearchSkill(null);
        setKnowledgeBaseSkill(null);
        setWebResearchAvailabilityReason(null);
        setWebResearchError('');

        if (!session) {
            setWebResearchStatus('idle');
            return () => {
                current = false;
            };
        }

        setWebResearchStatus('loading');
        void getCapabilityCatalog()
            .then((catalog) => {
                if (!current) return;
                const webSkill = catalog.skills.find((item) => item.name === 'web-research') || null;
                const knowledgeSkill =
                    catalog.skills.find((item) => item.name === 'knowledge-base') || null;
                setWebResearchSkill(webSkill);
                setKnowledgeBaseSkill(knowledgeSkill);
                setWebResearchAvailabilityReason(webSkill?.availability_reason ?? 'not_configured');
                setWebResearchStatus('ready');
            })
            .catch((error: unknown) => {
                if (!current) return;
                setWebResearchError(
                    error instanceof Error ? error.message : 'Web ResearchCapability DirectoryFailed to load。'
                );
                setWebResearchStatus('error');
            });

        return () => {
            current = false;
        };
    }, [session?.username]);

    useEffect(() => {
        const container = document.querySelector('.chat-container');
        if (container) container.scrollTop = container.scrollHeight;
    }, [messages]);

    useEffect(() => {
        const handleUnauthorized = () => clearAuthSession();
        window.addEventListener('unauthorized', handleUnauthorized);
        return () => window.removeEventListener('unauthorized', handleUnauthorized);
    }, []);

    const handleAuth = async (event: FormEvent) => {
        event.preventDefault();
        if (!email.trim() || !password) return;
        setAuthLoading(true);
        setAuthNotice('');
        try {
            const supabase = getSupabaseClient();
            const result =
                authMode === 'login'
                    ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
                    : await supabase.auth.signUp({
                        email: email.trim(),
                        password,
                        options: { emailRedirectTo: window.location.origin },
                    });
            if (result.error) throw result.error;
            if (!result.data.session) {
                setPassword('');
                setAuthNotice('RegistrationSuccess，Check it out.Email. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .。');
                return;
            }
            const response = await api.post<AuthSession>('/auth/supabase/exchange', {
                access_token: result.data.session.access_token,
            });
            const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
            if (signOutError) throw signOutError;
            installAuthSession(response.data);
            setPassword('');
        } catch (error: unknown) {
            setAuthNotice(error instanceof Error ? error.message : 'AuthenticationFailed，Check it out.EmailandPassword');
        } finally {
            setAuthLoading(false);
        }
    };

    const logout = async () => {
        setAuthLoading(true);
        threadLoadGeneration.current += 1;
        await revokeRefreshSession().catch(() => undefined);
        clearAuthSession();
        setThreads([]);
        setMessages([]);
        setThreadId('');
        setRunState(null);
        setEventError('');
        setSendingThreadId('');
        setAuthLoading(false);
    };

    const refreshWebResearchCapability = async () => {
        const username = getAuthSession()?.username;
        if (!username) return;
        setWebResearchStatus('loading');
        setWebResearchError('');

        try {
            const catalog = await getCapabilityCatalog();
            if (getAuthSession()?.username !== username) return;
            const webSkill = catalog.skills.find((item) => item.name === 'web-research') || null;
            const knowledgeSkill =
                catalog.skills.find((item) => item.name === 'knowledge-base') || null;
            setWebResearchSkill(webSkill);
            setKnowledgeBaseSkill(knowledgeSkill);
            setWebResearchAvailabilityReason(webSkill?.availability_reason ?? 'not_configured');
            setWebResearchStatus('ready');
            if (!webSkill?.available && selectedMode === 'web-research') setSelectedMode(null);
            if (!knowledgeSkill?.available && selectedMode === 'knowledge-base') setSelectedMode(null);
        } catch (error: unknown) {
            if (getAuthSession()?.username === username) {
                const message = error instanceof Error ? error.message : 'Web ResearchConfigure UpdatesFailed。';
                setWebResearchError(message);
                setWebResearchStatus('error');
            }
            throw error;
        }
    };

    const openThread = async (targetThreadId: string) => {
        const currentSession = getAuthSession();
        if (!currentSession) return;
        const generation = ++threadLoadGeneration.current;
        setThreadId(targetThreadId);
        setMessages([]);
        setRunState(null);
        setEventError('');
        setSelectedMode(null);
        setHistoryOpen(false);
        setNav('chat');

        try {
            const page = await getThreadMessages(targetThreadId, { limit: 200 });
            if (
                generation !== threadLoadGeneration.current ||
                getAuthSession()?.username !== currentSession.username
            ) {
                return;
            }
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
                if (
                    generation !== threadLoadGeneration.current ||
                    getAuthSession()?.username !== currentSession.username
                ) {
                    return;
                }
                setRunState(projection);
                setMessages((current) =>
                    generation === threadLoadGeneration.current
                        ? current.map((message) =>
                            message.runId === projection.runId && !message.isUser
                                ? {
                                    ...message,
                                    runTimeline: projection.timeline,
                                    runActiveDurationMs: projection.activeDurationMs,
                                    runActiveStartedAt: projection.activeStartedAt,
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
            setMessages((current) =>
                isCurrentThread()
                    ? current.map((message) =>
                        message.id === pendingAssistantId
                            ? {
                                ...message,
                                id: assistantMessageId,
                                runId: run.id,
                                status: run.status,
                            }
                            : message
                    )
                    : current
            );

            const refreshEventProjection = async (runStatus: string) => {
                if (!projection) return;
                const currentProjection = projection;
                try {
                    const nextProjection = await replayRunEvents(
                        currentProjection,
                        session.access_token
                    );
                    projection = nextProjection;
                    if (!isCurrentThread()) return;
                    setRunState(nextProjection);
                    setEventError('');
                    const displayStatus =
                        nextProjection.status === 'idle' ? runStatus : nextProjection.status;
                    setMessages((current) =>
                        isCurrentThread()
                            ? current.map((message) =>
                                message.id === assistantMessageId
                                    ? {
                                        ...message,
                                        text: nextProjection.messageText || message.text,
                                        status: nextProjection.messageStatus || displayStatus,
                                        isThinking:
                                            !nextProjection.terminal &&
                                            [
                                                'creating',
                                                'queued',
                                                'pending',
                                                'running',
                                                'cancelling',
                                            ].includes(displayStatus),
                                        runTimeline: nextProjection.timeline,
                                        runActiveDurationMs: nextProjection.activeDurationMs,
                                        runActiveStartedAt: nextProjection.activeStartedAt,
                                    }
                                    : message
                            )
                            : current
                    );
                    if (nextProjection.messageStatus === 'completed' && !completedMessage) {
                        const messagePage = await getThreadMessages(targetThreadId, { limit: 200 });
                        if (!isCurrentThread()) return;
                        const persistedMessage =
                            messagePage.messages.find(
                                (message) =>
                                    message.id === run.assistant_message_id &&
                                    message.role === 'assistant'
                            ) || null;
                        completedMessage = persistedMessage;
                        if (persistedMessage) {
                            setMessages((current) =>
                                isCurrentThread()
                                    ? current.map((message) =>
                                        message.id === assistantMessageId
                                            ? {
                                                ...message,
                                                text: persistedMessage.content,
                                                status: persistedMessage.status,
                                                isThinking: false,
                                                ragTrace: persistedMessage.rag_trace,
                                            }
                                            : message
                                    )
                                    : current
                            );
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
            while (run.status === 'queued' || run.status === 'pending' || run.status === 'running') {
                await new Promise((resolve) => window.setTimeout(resolve, 750));
                if (!isCurrentThread()) return;
                run = await getRun(run.id, session.access_token);
                await refreshEventProjection(run.status);
            }
            if (!isCurrentThread()) return;
            if (run.status === 'succeeded') {
                let assistantMessage: ThreadMessage | null = completedMessage;
                if (!assistantMessage) {
                    const messagePage = await getThreadMessages(targetThreadId, { limit: 200 });
                    if (!isCurrentThread()) return;
                    assistantMessage =
                        messagePage.messages.find(
                            (message) =>
                                message.id === run.assistant_message_id &&
                                message.role === 'assistant'
                        ) || null;
                }
                setMessages((current) =>
                    isCurrentThread()
                        ? current.map((message) =>
                            message.id === assistantMessageId
                                ? {
                                    ...message,
                                    text:
                                        assistantMessage?.content ||
                                        projection?.messageText ||
                                        'RunCompleted，But not yet.BackAssistant Content。',
                                    status: assistantMessage?.status || 'completed',
                                    isThinking: false,
                                    ragTrace: assistantMessage?.rag_trace || null,
                                    runTimeline: projection?.timeline || message.runTimeline,
                                    runActiveDurationMs:
                                        projection?.activeDurationMs ?? message.runActiveDurationMs,
                                    runActiveStartedAt:
                                        projection?.activeStartedAt ?? message.runActiveStartedAt,
                                }
                                : message
                        )
                        : current
                );
            } else {
                setMessages((current) =>
                    isCurrentThread()
                        ? current.map((message) =>
                            message.id === assistantMessageId
                                ? {
                                    ...message,
                                    text:
                                        run.status === 'waiting_input'
                                            ? projection?.pendingHitl?.prompt ||
                                            'Run is waiting for additional information。'
                                            : run.error?.message ||
                                            'Run incomplete, reconnect later。',
                                    status: run.status,
                                    isThinking: false,
                                    isHitlRequest: run.status === 'waiting_input',
                                    runTimeline: projection?.timeline || message.runTimeline,
                                    runActiveDurationMs:
                                        projection?.activeDurationMs ?? message.runActiveDurationMs,
                                    runActiveStartedAt:
                                        projection?.activeStartedAt ?? message.runActiveStartedAt,
                                }
                                : message
                        )
                        : current
                );
            }
        } catch (error: unknown) {
            if (isCurrentThread()) {
                setMessages((current) =>
                    isCurrentThread()
                        ? current.map((message) =>
                            message.id === assistantMessageId
                                ? {
                                    ...message,
                                    text:
                                        error instanceof Error
                                            ? error.message
                                            : 'SendFailed，Please, later.Retry',
                                    status: 'failed',
                                    isThinking: false,
                                }
                                : message
                        )
                        : current
                );
            }
        } finally {
            setSending(false);
            setSendingThreadId('');
        }
    };

    const onInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            void sendMessage();
        }
    };

    const scrollToSource = (messageId: string, chunkIndex: number) => {
        const references = document.getElementById(`references-${messageId}`);
        if (!(references instanceof HTMLDetailsElement)) return;
        references.open = true;
        window.requestAnimationFrame(() => {
            const source = document.getElementById(`chunk-${messageId}-${chunkIndex}`);
            if (!source) return;
            source.scrollIntoView({ behavior: 'smooth', block: 'center' });
            source.classList.add('highlight-chunk');
            window.setTimeout(() => source.classList.remove('highlight-chunk'), 2000);
        });
    };

    return (
        <div className="app-page">
            <div className="aurora-orb aurora-orb-one" aria-hidden="true" />
            <div className="aurora-orb aurora-orb-two" aria-hidden="true" />
            <div className="app-wrapper">
                <aside className="sidebar">
                    <div className="sidebar-header">
                        <div className="logo-icon">
                            <img src={superMewMark} className="brand-mark-image" alt="" />
                        </div>
                        <div className="brand-copy">
                            <h1>veriRAG</h1>
                            <span>Knowledge Copilot</span>
                        </div>
                    </div>
                    <div className="workspace-switcher">
                        <span className="workspace-orb" aria-hidden="true" />
                        <span className="workspace-copy">
                            <strong>veri Knowledge Base</strong>
                            <small>{session ? `${threads.length} conversations · Private` : 'Sign in to connect private knowledge'}</small>
                        </span>
                        <i className="fa-solid fa-chevron-down" aria-hidden="true" />
                    </div>
                    <nav className="sidebar-nav" aria-label="Main Navigator">
                        <button type="button" className="nav-btn" onClick={() => setNav('chat')}>
                            <i className="fa-regular fa-message" />
                            <span>Smart Chat</span>
                        </button>
                        <button
                            type="button"
                            className={`nav-btn ${historyOpen ? 'active' : ''}`}
                            onClick={() => setHistoryOpen(true)}
                        >
                            <i className="fa-solid fa-clock-rotate-left" />
                            <span>History</span>
                            {threads.length > 0 && <small className="nav-count">{threads.length}</small>}
                        </button>
                        {session?.role === 'admin' && (
                            <>
                                <button
                                    type="button"
                                    className={`nav-btn ${nav === 'settings' ? 'active' : ''}`}
                                    aria-label="Knowledge Base"
                                    onClick={() => setNav('settings')}
                                >
                                    <i className="fa-regular fa-bookmark" />
                                    <span>Knowledge Base</span>
                                </button>
                                <button
                                    type="button"
                                    className={`nav-btn ${nav === 'models' ? 'active' : ''}`}
                                    onClick={() => setNav('models')}
                                >
                                    <i className="fa-solid fa-microchip" />
                                    <span>LLM Models</span>
                                </button>
                                <button
                                    type="button"
                                    className={`nav-btn ${nav === 'capabilities' ? 'active' : ''}`}
                                    onClick={() => setNav('capabilities')}
                                >
                                    <i className="fa-solid fa-puzzle-piece" />
                                    <span>Skill / Tool</span>
                                </button>
                                <button
                                    type="button"
                                    className={`nav-btn ${nav === 'evaluations' ? 'active' : ''}`}
                                    onClick={() => setNav('evaluations')}
                                >
                                    <i className="fa-solid fa-flask-vial" />
                                    <span>Evaluation</span>
                                </button>
                            </>
                        )}
                    </nav>
                    {session && (
                        <>
                            <div className="sidebar-section-label">Recent dialogue</div>
                            <div className="sidebar-recents">
                                {threads.slice(0, 8).map((thread) => (
                                    <button
                                        key={thread.thread_id}
                                        type="button"
                                        className={`recent-thread ${thread.thread_id === threadId ? 'active' : ''}`}
                                        onClick={() => void openThread(thread.thread_id)}
                                    >
                                        <span className="recent-dot" aria-hidden="true" />
                                        <span className="recent-copy">
                                            <strong>{thread.title || 'Untitled conversation'}</strong>
                                            <small>{thread.message_count} messages</small>
                                        </span>
                                    </button>
                                ))}
                                {!threads.length && (
                                    <div className="recent-empty">No history yet. Ask SuperMew a question.</div>
                                )}
                            </div>
                        </>
                    )}
                    <div className="sidebar-bottom">
                        <div className="theme-control">
                            <span className="theme-control-label">
                                <i className={theme === 'light' ? 'fa-regular fa-sun' : 'fa-regular fa-moon'} />
                                <span>{theme === 'light' ? 'Light color mode' : 'Dark Mode'}</span>
                            </span>
                            <button
                                type="button"
                                className="theme-toggle"
                                role="switch"
                                aria-checked={theme === 'light'}
                                aria-label={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Lightcolor Mode'}
                                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                            >
                                <i
                                    className="fa-regular fa-sun theme-toggle-icon theme-toggle-sun"
                                    aria-hidden="true"
                                />
                                <i
                                    className="fa-regular fa-moon theme-toggle-icon theme-toggle-moon"
                                    aria-hidden="true"
                                />
                                <span className="theme-toggle-thumb" aria-hidden="true" />
                            </button>
                        </div>
                        {session && (
                            <div className="user-panel">
                                <span className="user-avatar">{session.username.slice(0, 2).toUpperCase()}</span>
                                <span className="user-copy">
                                    <strong>{session.username}</strong>
                                    <small>{session.role === 'admin' ? 'Administrator' : 'User'}</small>
                                </span>
                                <span className="user-actions">
                                    <button
                                        type="button"
                                        title="Sign out"
                                        aria-label="Sign out"
                                        onClick={() => void logout()}
                                    >
                                        <i className="fa-solid fa-arrow-right-from-bracket" />
                                    </button>
                                </span>
                            </div>
                        )}
                    </div>
                </aside>

                <main className="main-content">
                    {historyOpen && (
                        <div
                            className="history-backdrop"
                            onMouseDown={(event) => {
                                if (event.target === event.currentTarget) setHistoryOpen(false);
                            }}
                        >
                            <aside className="history-sidebar">
                                <div className="history-header">
                                    <div>
                                        <span className="panel-eyebrow">Conversation memory</span>
                                        <h2>History</h2>
                                    </div>
                                    <button
                                        type="button"
                                        className="close-btn"
                                        aria-label="Close History"
                                        onClick={() => setHistoryOpen(false)}
                                    >
                                        <i className="fa-solid fa-xmark" />
                                    </button>
                                </div>
                                <div className="history-summary">
                                    <span>
                                        <strong>{threads.length}</strong> conversations
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            void listThreads()
                                                .then(setThreads)
                                                .catch(() => undefined)
                                        }
                                    >
                                        <i className="fa-solid fa-rotate" />
                                        Refresh
                                    </button>
                                </div>
                                <div className="history-list">
                                    {threads.length === 0 ? (
                                        <div className="empty-history">
                                            <img
                                                src={emptyHistory}
                                                className="empty-illustration empty-history-illustration"
                                                alt=""
                                            />
                                            <h3>No history yet</h3>
                                            <p>Start a conversation and SuperMew will save it here.</p>
                                        </div>
                                    ) : (
                                        threads.map((thread) => (
                                            <button
                                                key={thread.thread_id}
                                                type="button"
                                                className={`history-item ${thread.thread_id === threadId ? 'active' : ''}`}
                                                onClick={() => void openThread(thread.thread_id)}
                                            >
                                                <strong>{thread.title || 'Untitled conversation'}</strong>
                                                <small>{thread.message_count} messages</small>
                                            </button>
                                        ))
                                    )}
                                </div>
                            </aside>
                        </div>
                    )}
                    {!authResolved ? (
                        <section className="auth-page auth-restore-page" role="status">
                            <div className="auth-panel auth-restore-panel">
                                <span className="auth-mini-logo">
                                    <img src={superMewMark} className="brand-mark-image" alt="" />
                                </span>
                                <i className="fa-solid fa-spinner fa-spin" />
                                <h1>Restoring sign-in...</h1>
                                <p>I am trying to reach you safely.PrivateKnowledge space…</p>
                            </div>
                        </section>
                    ) : !session ? (
                        <section className="auth-page">
                            <div className="auth-showcase">
                                <div className="auth-showcase-badge">
                                    <i className="fa-solid fa-sparkles" />
                                    <span>SuperMew Knowledge Copilot</span>
                                </div>
                                <h2>
                                    ♪ Let every knowledge
                                    <br />
                                    There is a clear echo.。
                                </h2>
                                <p>Hybrid retrieval, parallel agents, evidence ranking, and traceable citations in one workspace.</p>
                                <div className="auth-feature-list">
                                    <div>
                                        <i className="fa-solid fa-magnifying-glass-chart" />
                                        <span>
                                            <strong>Hybrid RAG</strong>
                                            <small>Dense + BM25 + Rerank</small>
                                        </span>
                                    </div>
                                    <div>
                                        <i className="fa-solid fa-diagram-project" />
                                        <span>
                                            <strong>Parallel agents</strong>
                                            <small>Break down and synthesize complex questions</small>
                                        </span>
                                    </div>
                                    <div>
                                        <i className="fa-regular fa-file-lines" />
                                        <span>
                                            <strong>Cited evidence</strong>
                                            <small>Match answers to their original sources</small>
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="auth-panel">
                                <div className="auth-panel-heading">
                                    <span className="auth-mini-logo">
                                        <img src={superMewMark} className="brand-mark-image" alt="" />
                                    </span>
                                    <div>
                                        <span className="auth-eyebrow">
                                            {authMode === 'login' ? 'Welcome back' : 'Create account'}
                                        </span>
                                        <h1>{authMode === 'login' ? 'Sign in to veriRAG' : 'Create your veriRAG account'}</h1>
                                    </div>
                                </div>
                                <p className="auth-description">
                                    {authMode === 'login'
                                        ? 'Open your private knowledge space and continue where you left off.'
                                        : 'Create an account to start chats and save your history.'}
                                </p>
                                {authNotice && (
                                    <p className="operation-notice" role="status">
                                        {authNotice}
                                    </p>
                                )}
                                <form className="auth-form" onSubmit={handleAuth}>
                                    <label className="form-field">
                                        <span>Email</span>
                                        <span className="field-input">
                                            <i className="fa-regular fa-envelope" />
                                            <input
                                                value={email}
                                                onChange={(event) => setEmail(event.target.value)}
                                                type="email"
                                                autoComplete="email"
                                                placeholder="Enter your email"
                                            />
                                        </span>
                                    </label>
                                    <label className="form-field">
                                        <span>Password</span>
                                        <span className="field-input">
                                            <i className="fa-solid fa-lock" />
                                            <input
                                                value={password}
                                                onChange={(event) => setPassword(event.target.value)}
                                                type="password"
                                                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                                                placeholder="Enter your password"
                                            />
                                        </span>
                                    </label>
                                    <button className="auth-submit" type="submit" disabled={authLoading}>
                                        <span>
                                            {authLoading
                                                ? 'Connecting...'
                                                : authMode === 'login'
                                                    ? 'Open workspace'
                                                    : 'Create account'}
                                        </span>
                                        <i
                                            className={
                                                authLoading ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-arrow-right'
                                            }
                                        />
                                    </button>
                                </form>
                                <div className="auth-divider">
                                    <span>or</span>
                                </div>
                                <button
                                    className="auth-switch"
                                    type="button"
                                    onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                                >
                                    {authMode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
                                </button>
                                <p className="auth-footnote">By signing in, you acknowledge that AI output requires human review.</p>
                            </div>
                        </section>
                    ) : nav === 'chat' || nav === 'history' ? (
                        <div className="chat-workspace">
                            <section className="chat-area">
                                <header className="chat-header">
                                    <div className="header-info">
                                        <h1>{threadId ? 'Knowledge Chat' : 'New chat'}</h1>
                                        <span className="header-status-line">
                                            <span className="status-dot" />
                                            <span>{sending ? 'SuperMew is thinking' : 'SuperMew is online'}</span>
                                            <span>·</span>
                                            <span>Context synced</span>
                                        </span>
                                    </div>
                                    <div className="chat-header-actions">
                                        <button
                                            type="button"
                                            title="History"
                                            aria-label="Open History"
                                            onClick={() => setHistoryOpen(true)}
                                        >
                                            <i className="fa-solid fa-clock-rotate-left" />
                                        </button>
                                    </div>
                                </header>
                                <div className="chat-container">
                                    {messages.length === 0 ? (
                                        <section className="welcome-screen">
                                            <img src={superMewMascot} className="welcome-avatar" alt="" />
                                            <span className="welcome-eyebrow">
                                                <i className="fa-solid fa-sparkles" /> SuperMew is ready
                                            </span>
                                            <h2>Hi, I am SuperMew.</h2>
                                            <p>I’ll search your Knowledge Base, show the process, and link key conclusions to the original evidence.</p>
                                            <div className="welcome-mode-grid" aria-label="Choose a mode">
                                                <button
                                                    type="button"
                                                    className={selectedMode ? '' : 'active'}
                                                    aria-pressed={!selectedMode}
                                                    onClick={() => setSelectedMode(null)}
                                                >
                                                    <span>
                                                        <i className="fa-regular fa-message" />
                                                    </span>
                                                    <strong>Smart Chat</strong>
                                                    <small>Automatically choose the right tools</small>
                                                </button>
                                                <button
                                                    type="button"
                                                    className={selectedMode === 'knowledge-base' ? 'active' : ''}
                                                    aria-pressed={selectedMode === 'knowledge-base'}
                                                    disabled={
                                                        webResearchStatus === 'loading' ||
                                                        !knowledgeBaseSkill?.available
                                                    }
                                                    title={
                                                        knowledgeBaseSkill?.available
                                                            ? 'Use Knowledge Base Q&A'
                                                            : 'Knowledge Base is not ready'
                                                    }
                                                    onClick={() => setSelectedMode('knowledge-base')}
                                                >
                                                    <span>
                                                        <i className="fa-solid fa-book-open" />
                                                    </span>
                                                    <strong>Knowledge Base</strong>
                                                    <small>Search private knowledge</small>
                                                </button>
                                                <button
                                                    type="button"
                                                    className={selectedMode === 'web-research' ? 'active' : ''}
                                                    aria-pressed={selectedMode === 'web-research'}
                                                    disabled={
                                                        webResearchStatus === 'loading' ||
                                                        !webResearchSkill?.available
                                                    }
                                                    title={
                                                        webResearchStatus === 'error'
                                                            ? webResearchError
                                                            : webResearchAvailabilityReason === 'permission_required'
                                                                ? 'Your account does not have permission'
                                                                : webResearchAvailabilityReason === 'not_configured'
                                                                    ? 'Ask an administrator to enable it in Skill / Tool management'
                                                                    : undefined
                                                    }
                                                    onClick={() => setSelectedMode('web-research')}
                                                >
                                                    <span>
                                                        <i className="fa-solid fa-globe" />
                                                    </span>
                                                    <strong>Web Research</strong>
                                                    <small>
                                                        {webResearchStatus === 'loading'
                                                            ? 'Checking availability...'
                                                            : webResearchSkill?.available
                                                                ? 'Search public sources'
                                                                : webResearchAvailabilityReason ===
                                                                    'permission_required'
                                                                    ? 'Your account does not have permission'
                                                                    : 'An administrator must enable Web Research'}
                                                    </small>
                                                </button>
                                                <button type="button" onClick={() => setNav('chat')}>
                                                    <span>
                                                        <i className="fa-solid fa-database" />
                                                    </span>
                                                    <strong>SQL Assistant</strong>
                                                    <small>Analyze data in read-only mode</small>
                                                </button>
                                                <button type="button" onClick={() => setNav('chat')}>
                                                    <span>
                                                        <i className="fa-solid fa-terminal" />
                                                    </span>
                                                    <strong>Code Sandbox</strong>
                                                    <small>Run code in an isolated environment</small>
                                                </button>
                                            </div>
                                            {webResearchStatus === 'error' && (
                                                <p className="mode-catalog-error" role="status">
                                                    {webResearchError}
                                                </p>
                                            )}
                                        </section>
                                    ) : (
                                        messages.map((message) => (
                                            <article
                                                key={message.id}
                                                id={`message-${message.id}`}
                                                className={
                                                    message.isUser ? 'chat-message chat-message-user' : 'chat-message'
                                                }
                                            >
                                                <div
                                                    className="message-bubble"
                                                    aria-live={message.isThinking ? 'polite' : undefined}
                                                >
                                                    {message.text || (message.isThinking ? 'Processing…' : '')}
                                                </div>
                                                {!message.isUser &&
                                                    Boolean(message.ragTrace?.retrieved_chunks?.length) && (
                                                        <details
                                                            className="references-details references-section"
                                                            id={`references-${message.id}`}
                                                        >
                                                            <summary className="references-title">
                                                                <span>
                                                                    <i
                                                                        className="fa-solid fa-link"
                                                                        aria-hidden="true"
                                                                    />
                                                                    References
                                                                </span>
                                                                <small>
                                                                    {message.ragTrace?.retrieved_chunks?.length} individualchunks
                                                                </small>
                                                            </summary>
                                                            <ul className="sources-list references-list">
                                                                {message.ragTrace?.retrieved_chunks?.map(
                                                                    (source, index) => (
                                                                        <li
                                                                            className="source-item"
                                                                            id={`chunk-${message.id}-${index + 1}`}
                                                                            key={`${source.filename}:${source.chunk_id}`}
                                                                        >
                                                                            <button
                                                                                className="ref-index"
                                                                                type="button"
                                                                                aria-label={`Jump to Reference ${index + 1}`}
                                                                                onClick={() =>
                                                                                    scrollToSource(
                                                                                        message.id,
                                                                                        index + 1
                                                                                    )
                                                                                }
                                                                            >
                                                                                {index + 1}
                                                                            </button>
                                                                            <div className="source-content">
                                                                                <div className="source-title-line">
                                                                                    <strong className="source-file">
                                                                                        <i
                                                                                            className="fa-regular fa-file-lines"
                                                                                            aria-hidden="true"
                                                                                        />
                                                                                        {source.filename}
                                                                                    </strong>
                                                                                    {source.page_number && (
                                                                                        <span className="source-page">
                                                                                            Page {source.page_number} page
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                <div className="source-meta-line">
                                                                                    RRF #
                                                                                    {source.rrf_rank || index + 1}
                                                                                    {source.rerank_score != null &&
                                                                                        ` · Prefecture ${source.rerank_score.toFixed(2)}`}
                                                                                </div>
                                                                                {source.text && (
                                                                                    <p className="source-excerpt">
                                                                                        {source.text}
                                                                                    </p>
                                                                                )}
                                                                            </div>
                                                                        </li>
                                                                    )
                                                                )}
                                                            </ul>
                                                        </details>
                                                    )}
                                            </article>
                                        ))
                                    )}
                                </div>
                                <div className="input-area-wrapper">
                                    {selectedMode === 'knowledge-base' && (
                                        <div className="selected-mode-banner">
                                            <i className="fa-solid fa-book-open" aria-hidden="true" />
                                            <span>Knowledge Base Q&A · Search private knowledge</span>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedMode(null)}
                                                aria-label="Back to Smart Chat"
                                            >
                                                Back to Smart Chat
                                            </button>
                                        </div>
                                    )}
                                    {selectedMode === 'web-research' && (
                                        <div className="selected-mode-banner">
                                            <i className="fa-solid fa-globe" aria-hidden="true" />
                                            <span>Web Research · Search public sources</span>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedMode(null)}
                                                aria-label="Back to Smart Chat"
                                            >
                                                Back to Smart Chat
                                            </button>
                                        </div>
                                    )}
                                    {selectedMode === null && messages.length > 0 && (
                                        <div className="selected-mode-banner">
                                            <i className="fa-solid fa-globe" aria-hidden="true" />
                                            <span>Need to search public sources?</span>
                                            <button
                                                type="button"
                                                disabled={!webResearchSkill?.available}
                                                onClick={() => setSelectedMode('web-research')}
                                                aria-label="Switch to Web Research"
                                            >
                                                Web Research
                                            </button>
                                        </div>
                                    )}
                                    <div className="input-area">
                                        <button
                                            className="attach-btn"
                                            type="button"
                                            title="Chat attachments are not supported in this version"
                                            aria-label="Chat attachments are unavailable"
                                            disabled
                                        >
                                            <i className="fa-solid fa-paperclip" />
                                        </button>
                                        <textarea
                                            className="chat-input-textarea"
                                            value={input}
                                            onChange={(event) => setInput(event.target.value)}
                                            onKeyDown={onInputKeyDown}
                                            placeholder={
                                                selectedMode === 'web-research'
                                                    ? 'Describe a public topic to research...'
                                                    : selectedMode === 'knowledge-base'
                                                        ? 'Ask about uploaded documents and specify the sources you need...'
                                                        : 'Ask SuperMew anything...'
                                            }
                                            rows={1}
                                        />
                                        <button
                                            type="button"
                                            className="send-btn"
                                            disabled={!input.trim() || sending}
                                            onClick={() => void sendMessage()}
                                            aria-label="Send message"
                                        >
                                            <i
                                                className={
                                                    sending ? 'fa-solid fa-spinner fa-spin' : 'fa-regular fa-paper-plane'
                                                }
                                            />
                                        </button>
                                    </div>
                                    <div className="input-footer">
                                        <span>
                                            {selectedMode === 'web-research'
                                                ? 'Web information can change; verify the source and publication date.'
                                                : selectedMode === 'knowledge-base'
                                                    ? 'Answers will use uploaded documents and link to the original evidence.'
                                                    : 'SuperMew · Credible knowledge desk'}
                                        </span>
                                        <span>
                                            <kbd>Enter</kbd> Send · <kbd>Shift</kbd> + <kbd>Enter</kbd> New line
                                        </span>
                                    </div>
                                </div>
                            </section>
                            <LiveEvidencePanel
                                threadId={threadId}
                                messages={messages}
                                runState={runState}
                                isSending={sending && sendingThreadId === threadId}
                                eventError={eventError}
                                onSourceClick={scrollToSource}
                            />
                        </div>
                    ) : (
                        <section
                            className={
                                nav === 'capabilities'
                                    ? 'chat-area capability-admin-host'
                                    : nav === 'models'
                                        ? 'chat-area model-center-host'
                                    : nav === 'settings'
                                        ? 'chat-area knowledge-base-host'
                                    : nav === 'evaluations'
                                        ? 'chat-area evaluation-host'
                                        : 'chat-area'
                            }
                            style={{
                                width: '100%',
                                padding:
                                    nav === 'capabilities' || nav === 'settings' || nav === 'models' || nav === 'evaluations'
                                        ? 0
                                        : 32,
                            }}
                        >
                            {nav === 'capabilities' ? (
                                <Suspense fallback={<div role="status">Loading Capability management…</div>}>
                                    <CapabilityAdminPage
                                        key={session?.username}
                                        onWebResearchUpdated={refreshWebResearchCapability}
                                    />
                                </Suspense>
                            ) : nav === 'settings' ? (
                                <Suspense fallback={<div role="status">Loading Knowledge Base…</div>}>
                                    <KnowledgeBasePage key={session?.username} />
                                </Suspense>
                            ) : nav === 'models' ? (
                                <Suspense fallback={<div role="status">Loading LLM Models…</div>}>
                                    <ModelCenterPage key={session?.username} />
                                </Suspense>
                            ) : nav === 'evaluations' ? (
                                <Suspense fallback={<div role="status">Loading  Evaluation…</div>}>
                                    <EvaluationsPage key={session?.username} />
                                </Suspense>
                            ) : (
                                <h1>Admin workspace</h1>
                            )}
                        </section>
                    )}
                </main>
            </div>
        </div>
    );
}