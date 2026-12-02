import type { ThreadSummary } from '@/types/threads';
import emptyHistory from '@/assets/images/empty-history.webp';

interface HistoryDrawerProps {
    open: boolean;
    threads: ThreadSummary[];
    threadId: string;
    onClose: () => void;
    onRefresh: () => void;
    onOpenThread: (threadId: string) => void;
}

export default function HistoryDrawer({
    open,
    threads,
    threadId,
    onClose,
    onRefresh,
    onOpenThread,
}: HistoryDrawerProps) {
    if (!open) return null;

    return (
        <div
            className="history-backdrop"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <aside className="history-sidebar">
                <div className="history-header">
                    <div>
                        <span className="panel-eyebrow">Conversation memory</span>
                        <h2>History</h2>
                    </div>
                    <button type="button" className="close-btn" aria-label="Close History" onClick={onClose}>
                        <i className="fa-solid fa-xmark" />
                    </button>
                </div>
                <div className="history-summary">
                    <span>
                        <strong>{threads.length}</strong> conversations
                    </span>
                    <button type="button" onClick={onRefresh}>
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
                                onClick={() => onOpenThread(thread.thread_id)}
                            >
                                <strong>{thread.title || 'Untitled conversation'}</strong>
                                <small>{thread.message_count} messages</small>
                            </button>
                        ))
                    )}
                </div>
            </aside>
        </div>
    );
}
