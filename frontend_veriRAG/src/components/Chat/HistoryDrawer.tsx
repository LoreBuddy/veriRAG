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
                    <button type="button" className="close-btn" aria-label="关闭History" onClick={onClose}>
                        <i className="fa-solid fa-xmark" />
                    </button>
                </div>
                <div className="history-summary">
                    <span>
                        <strong>{threads.length}</strong> 个对话
                    </span>
                    <button type="button" onClick={onRefresh}>
                        <i className="fa-solid fa-rotate" />
                        刷新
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
                            <h3>暂无历史记录</h3>
                            <p>开始一段新对话后，喵喵会在这里替你保存。</p>
                        </div>
                    ) : (
                        threads.map((thread) => (
                            <button
                                key={thread.thread_id}
                                type="button"
                                className={`history-item ${thread.thread_id === threadId ? 'active' : ''}`}
                                onClick={() => onOpenThread(thread.thread_id)}
                            >
                                <strong>{thread.title || '未命名对话'}</strong>
                                <small>{thread.message_count} 条消息</small>
                            </button>
                        ))
                    )}
                </div>
            </aside>
        </div>
    );
}
