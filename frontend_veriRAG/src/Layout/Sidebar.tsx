import type { AuthSession } from '@/auth/session';
import type { ThreadSummary } from '@/types/threads';
import type { AdminNav, Nav, Theme } from '@/types/app';
import veriRAGMark from '@/assets/images/supermew-mark.png';
import NavButton from './NavButton';
import ThemeToggle from './ThemeToggle';

interface SidebarProps {
    session: AuthSession | null;
    threads: ThreadSummary[];
    threadId: string;
    nav: Nav;
    historyOpen: boolean;
    theme: Theme;
    onNavigate: (nav: Nav) => void;
    onOpenHistory: () => void;
    onOpenThread: (threadId: string) => void;
    onToggleTheme: () => void;
    onLogout: () => void;
}

const ADMIN_NAV: { nav: AdminNav; icon: string; label: string; ariaLabel?: string }[] = [
    { nav: 'settings', icon: 'fa-regular fa-bookmark', label: 'Knowledge Base', ariaLabel: 'Knowledge Base' },
    { nav: 'models', icon: 'fa-solid fa-microchip', label: 'LLM Models' },
    { nav: 'capabilities', icon: 'fa-solid fa-puzzle-piece', label: 'Skill / Tool' },
    { nav: 'evaluations', icon: 'fa-solid fa-flask-vial', label: 'Evaluation' },
    { nav: 'learning', icon: 'fa-solid fa-graduation-cap', label: 'Learning' },
    { nav: 'support', icon: 'fa-solid fa-headset', label: 'Support' },
];

const RECENT_LIMIT = 8;

export default function Sidebar({
    session,
    threads,
    threadId,
    nav,
    historyOpen,
    theme,
    onNavigate,
    onOpenHistory,
    onOpenThread,
    onToggleTheme,
    onLogout,
}: SidebarProps) {
    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <div className="logo-icon">
                    <img src={veriRAGMark} className="brand-mark-image" alt="" />
                </div>
                <div className="brand-copy">
                    <h1>veriRAG</h1>
                    <span>Knowledge Copilot</span>
                </div>
            </div>

            <div
                className="workspace-switcher"
                role="button"
                tabIndex={0}
                aria-label="Open History"
                onClick={onOpenHistory}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onOpenHistory();
                    }
                }}
            >
                <span className="workspace-orb" aria-hidden="true" />
                <span className="workspace-copy">
                    <strong>veri Knowledge Base</strong>
                    <small>{session ? `${threads.length} conversations · Private` : 'Sign in to connect private knowledge'}</small>
                </span>
                <i className="fa-solid fa-chevron-down" aria-hidden="true" />
            </div>

            <nav className="sidebar-nav" aria-label="Navigation">
                <NavButton icon="fa-regular fa-message" label="Smart Chat" onClick={() => onNavigate('chat')} />
                <NavButton
                    icon="fa-solid fa-clock-rotate-left"
                    label="History"
                    active={historyOpen}
                    count={threads.length}
                    onClick={onOpenHistory}
                />
                {session?.role === 'admin' &&
                    ADMIN_NAV.map((item) => (
                        <NavButton
                            key={item.nav}
                            icon={item.icon}
                            label={item.label}
                            ariaLabel={item.ariaLabel}
                            active={nav === item.nav}
                            onClick={() => onNavigate(item.nav)}
                        />
                    ))}
            </nav>

            {/* {session && (
                <>
                    <div className="sidebar-section-label">Recent</div>
                    <div className="sidebar-recents">
                        {threads.slice(0, RECENT_LIMIT).map((thread) => (
                            <button
                                key={thread.thread_id}
                                type="button"
                                className={`recent-thread ${thread.thread_id === threadId ? 'active' : ''}`}
                                onClick={() => onOpenThread(thread.thread_id)}
                            >
                                <span className="recent-dot" aria-hidden="true" />
                                <span className="recent-copy">
                                    <strong>{thread.title || 'Untitled conversation'}</strong>
                                    <small>{thread.message_count} messages</small>
                                </span>
                            </button>
                        ))}
                        {!threads.length && (
                            <div className="recent-empty">No history yet. Ask veriRAG a question.</div>
                        )}
                    </div>
                </>
            )}
 */}
            <div className="sidebar-bottom">
                <ThemeToggle theme={theme} onToggle={onToggleTheme} />
                {session && (
                    <div className="user-panel">
                        <span className="user-avatar">{session.username.slice(0, 2).toUpperCase()}</span>
                        <span className="user-copy">
                            <strong>{session.username}</strong>
                            <small>{session.role === 'admin' ? 'Administrator' : 'User'}</small>
                        </span>
                        <span className="user-actions">
                            <button type="button" title="Sign out" aria-label="Sign out" onClick={onLogout}>
                                <i className="fa-solid fa-arrow-right-from-bracket" />
                            </button>
                        </span>
                    </div>
                )}
            </div>
        </aside>
    );
}
