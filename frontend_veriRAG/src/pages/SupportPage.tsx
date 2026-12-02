import { useEffect, useState, type FormEvent } from 'react';
import { wikiApi } from '@/utils/wikiApi';
import './css/support-page.css';

type TicketStatus = 'open' | 'in_progress' | 'resolved';
type TicketPriority = 'low' | 'medium' | 'high' | null;

interface SupportTicket {
    id: string;
    title: string;
    description: string;
    sourceRepository: string;
    sourceUrl: string;
    sourceState: 'open' | 'closed';
    status: TicketStatus;
    priority: TicketPriority;
    labels: string[];
    sourceCreatedAt: string;
    createdAt: string;
    updatedAt: string;
}

type TicketDraft = Pick<SupportTicket, 'title' | 'description' | 'priority' | 'status'>;

interface TicketPage {
    tickets: SupportTicket[];
    total: number;
    page: number;
    pageSize: number;
    pageCount: number;
}

interface QueueSummary {
    total: number;
    open: number;
    in_progress: number;
    resolved: number;
    high_priority: number;
}

const PAGE_SIZE = 10;
const EMPTY_SUMMARY: QueueSummary = {
    total: 0,
    open: 0,
    in_progress: 0,
    resolved: 0,
    high_priority: 0,
};

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'An unexpected error occurred.';
}

function statusLabel(status: TicketStatus): string {
    return status.replace('_', ' ');
}

function isTicketStatus(value: string): value is TicketStatus {
    return value === 'open' || value === 'in_progress' || value === 'resolved';
}

function ticketPriority(value: string): TicketPriority {
    if (value === 'low' || value === 'medium' || value === 'high') return value;
    return null;
}

export default function SupportPage() {
    const [page, setPage] = useState(1);
    const [searchText, setSearchText] = useState('');
    const [query, setQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [ticketPage, setTicketPage] = useState<TicketPage | null>(null);
    const [summary, setSummary] = useState(EMPTY_SUMMARY);
    const [selectedId, setSelectedId] = useState('');
    const [writeToken, setWriteToken] = useState('');
    const [draft, setDraft] = useState<TicketDraft | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editError, setEditError] = useState('');
    const [editMessage, setEditMessage] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [reloadKey, setReloadKey] = useState(0);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        setIsLoading(true);
        setError('');

        Promise.all([
            wikiApi.get<TicketPage>('/support/tickets', {
                params: {
                    page,
                    pageSize: PAGE_SIZE,
                    query: query || undefined,
                    status: statusFilter || undefined,
                },
            }),
            wikiApi.get<QueueSummary>('/support/queue-summary'),
        ])
            .then(([ticketResponse, summaryResponse]) => {
                if (!active) return;
                const nextPage = ticketResponse.data;
                setTicketPage(nextPage);
                setSummary(summaryResponse.data);
                setSelectedId((current) =>
                    nextPage.tickets.some((ticket) => ticket.id === current)
                        ? current
                        : nextPage.tickets[0]?.id ?? ''
                );
            })
            .catch((requestError: unknown) => {
                if (active) setError(errorMessage(requestError));
            })
            .finally(() => {
                if (active) setIsLoading(false);
            });

        return () => {
            active = false;
        };
    }, [page, query, statusFilter, reloadKey]);

    const selectedTicket = ticketPage?.tickets.find((ticket) => ticket.id === selectedId) ?? null;

    function submitSearch(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setPage(1);
        setQuery(searchText.trim());
    }

    function startEditing() {
        if (!selectedTicket || !writeToken.trim()) return;
        setDraft({
            title: selectedTicket.title,
            description: selectedTicket.description,
            priority: selectedTicket.priority,
            status: selectedTicket.status,
        });
        setEditError('');
        setEditMessage('');
        setIsEditing(true);
    }

    function cancelEditing() {
        setIsEditing(false);
        setDraft(null);
        setEditError('');
    }

    async function saveTicket(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!selectedTicket || !draft) return;
        const token = writeToken.trim();
        if (!token) {
            setEditError('Enter the Support API write token before saving.');
            return;
        }

        setIsSaving(true);
        setEditError('');
        setEditMessage('');
        try {
            await wikiApi.patch<SupportTicket>(
                `/support/tickets/${encodeURIComponent(selectedTicket.id)}`,
                draft,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setIsEditing(false);
            setDraft(null);
            setEditMessage('Ticket updated locally.');
            setReloadKey((current) => current + 1);
        } catch (requestError: unknown) {
            setEditError(errorMessage(requestError));
        } finally {
            setIsSaving(false);
        }
    }

    const pageCount = Math.max(ticketPage?.pageCount ?? 1, 1);

    return (
        <div className="support-page">
            <header className="support-heading">
                <div>
                    <span className="support-eyebrow">PRODUCT LAYER</span>
                    <h1>Support</h1>
                    <p>Issue-backed support queue for MCP developers.</p>
                </div>
                <div className="support-heading-actions">
                    <button
                        type="button"
                        className="support-button"
                        aria-label="Refresh support data"
                        disabled={isLoading || isEditing || isSaving}
                        onClick={() => {
                            setEditMessage('');
                            setReloadKey((current) => current + 1);
                        }}
                    >
                        <i className="fa-solid fa-rotate" aria-hidden="true" />
                        Refresh
                    </button>
                    <span className="support-heading-icon" aria-hidden="true">
                        <i className="fa-solid fa-headset" />
                    </span>
                </div>
            </header>

            <div className="support-source-note">
                <i className="fa-solid fa-circle-info" aria-hidden="true" />
                <span>
                    Real issues from the MCP TypeScript SDK and Inspector repositories. Ticket edits are local;
                    source GitHub issues are unchanged.
                </span>
            </div>

            <label className="support-write-token">
                <span>Support API write token</span>
                <input
                    type="password"
                    aria-label="Support API write token"
                    autoComplete="off"
                    value={writeToken}
                    onChange={(event) => setWriteToken(event.target.value)}
                    placeholder="Required to edit tickets"
                />
            </label>

            <section className="support-stats" aria-label="Support queue summary">
                <div className="support-stat">
                    <span>Total tickets</span>
                    <strong>{summary.total}</strong>
                </div>
                <div className="support-stat">
                    <span>Open</span>
                    <strong>{summary.open}</strong>
                </div>
                <div className="support-stat">
                    <span>In progress</span>
                    <strong>{summary.in_progress}</strong>
                </div>
                <div className="support-stat">
                    <span>Resolved</span>
                    <strong>{summary.resolved}</strong>
                </div>
                <div className="support-stat">
                    <span>High priority</span>
                    <strong>{summary.high_priority}</strong>
                </div>
            </section>

            <form className="support-filters" onSubmit={submitSearch}>
                <label className="support-search">
                    <span className="support-visually-hidden">Search support tickets</span>
                    <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                    <input
                        value={searchText}
                        onChange={(event) => setSearchText(event.target.value)}
                        disabled={isEditing || isSaving}
                        placeholder="Search issues or repositories"
                    />
                </label>
                <label className="support-status-filter">
                    <span className="support-visually-hidden">Filter by status</span>
                    <select
                        value={statusFilter}
                        disabled={isEditing || isSaving}
                        onChange={(event) => {
                            setStatusFilter(event.target.value);
                            setPage(1);
                        }}
                    >
                        <option value="">All statuses</option>
                        <option value="open">Open</option>
                        <option value="in_progress">In progress</option>
                        <option value="resolved">Resolved</option>
                    </select>
                </label>
                <button
                    type="submit"
                    className="support-button support-button-primary"
                    disabled={isEditing || isSaving}
                >
                    Search
                </button>
            </form>

            {error && (
                <div className="support-error" role="alert">
                    <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}

            <div className="support-workspace">
                <section className="support-ticket-list" aria-label="Support tickets">
                    <div className="support-panel-heading">
                        <div>
                            <h2>Tickets</h2>
                            <p>{ticketPage?.total ?? 0} matching records</p>
                        </div>
                        <span className="support-page-size">10 per page</span>
                    </div>

                    {isLoading ? (
                        <div className="support-list-state" role="status">
                            <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                            Loading support tickets…
                        </div>
                    ) : ticketPage?.tickets.length ? (
                        <div className="support-ticket-items">
                            {ticketPage.tickets.map((ticket) => (
                                <button
                                    key={ticket.id}
                                    type="button"
                                    className={`support-ticket-item${ticket.id === selectedId ? ' is-selected' : ''}`}
                                    aria-current={ticket.id === selectedId ? 'true' : undefined}
                                    disabled={isEditing || isSaving}
                                    onClick={() => {
                                        setSelectedId(ticket.id);
                                        setIsEditing(false);
                                        setDraft(null);
                                        setEditError('');
                                        setEditMessage('');
                                    }}
                                >
                                    <span className="support-ticket-item-top">
                                        <strong>{ticket.title}</strong>
                                        <span className={`support-badge status-${ticket.status}`}>
                                            {statusLabel(ticket.status)}
                                        </span>
                                    </span>
                                    <span className="support-ticket-item-meta">
                                        <code>{ticket.id}</code>
                                        <span>{ticket.sourceRepository}</span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    ) : (
                        <div className="support-list-state">No support tickets match these filters.</div>
                    )}

                    <nav className="support-pagination" aria-label="Support ticket pages">
                        <button
                            type="button"
                            className="support-button"
                            aria-label="Previous support ticket page"
                            disabled={isLoading || isEditing || isSaving || page <= 1}
                            onClick={() => setPage((current) => Math.max(1, current - 1))}
                        >
                            <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                            Previous
                        </button>
                        <span aria-live="polite">
                            Page {page} of {pageCount}
                        </span>
                        <button
                            type="button"
                            className="support-button"
                            aria-label="Next support ticket page"
                            disabled={isLoading || isEditing || isSaving || page >= pageCount}
                            onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                        >
                            Next
                            <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                        </button>
                    </nav>
                </section>

                <section className="support-ticket-detail" aria-label="Ticket details">
                    {selectedTicket ? (
                        <>
                            <div className="support-detail-heading">
                                <div>
                                    <span className="support-eyebrow">TICKET {selectedTicket.id}</span>
                                    <h2>{selectedTicket.title}</h2>
                                </div>
                                {!isEditing && (
                                    <button
                                        type="button"
                                        className="support-button support-button-primary"
                                        aria-label="Edit ticket"
                                        onClick={startEditing}
                                        disabled={!writeToken.trim()}
                                        title={!writeToken.trim() ? 'Enter the Support API write token to edit' : undefined}
                                    >
                                        Edit ticket
                                    </button>
                                )}
                            </div>

                            {isEditing && draft ? (
                                <form className="support-edit-form" onSubmit={saveTicket}>
                                    <label>
                                        <span>Title</span>
                                        <input
                                            required
                                            maxLength={300}
                                            value={draft.title}
                                            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                                        />
                                    </label>
                                    <label>
                                        <span>Description</span>
                                        <textarea
                                            required
                                            maxLength={300}
                                            rows={4}
                                            value={draft.description}
                                            onChange={(event) =>
                                                setDraft({ ...draft, description: event.target.value })
                                            }
                                        />
                                    </label>
                                    <div className="support-edit-fields">
                                        <label>
                                            <span>Priority</span>
                                            <select
                                                value={draft.priority ?? ''}
                                                onChange={(event) =>
                                                    setDraft({ ...draft, priority: ticketPriority(event.target.value) })
                                                }
                                            >
                                                <option value="">No priority</option>
                                                <option value="low">Low</option>
                                                <option value="medium">Medium</option>
                                                <option value="high">High</option>
                                            </select>
                                        </label>
                                        <label>
                                            <span>Local status</span>
                                            <select
                                                value={draft.status}
                                                onChange={(event) => {
                                                    if (isTicketStatus(event.target.value)) {
                                                        setDraft({ ...draft, status: event.target.value });
                                                    }
                                                }}
                                            >
                                                <option value="open">Open</option>
                                                <option value="in_progress">In progress</option>
                                                <option value="resolved">Resolved</option>
                                            </select>
                                        </label>
                                    </div>
                                    {editError && <p className="support-error" role="alert">{editError}</p>}
                                    <div className="support-edit-actions">
                                        <button type="button" className="support-button" onClick={cancelEditing}>
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            className="support-button support-button-primary"
                                            disabled={isSaving || !writeToken.trim()}
                                        >
                                            {isSaving ? 'Saving…' : 'Save changes'}
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <>
                                    <p className="support-ticket-description">{selectedTicket.description}</p>
                                    {selectedTicket.priority && (
                                        <span className={`support-badge priority-${selectedTicket.priority}`}>
                                            {selectedTicket.priority} priority
                                        </span>
                                    )}
                                    <dl className="support-ticket-facts">
                                        <div>
                                            <dt>Repository</dt>
                                            <dd>{selectedTicket.sourceRepository}</dd>
                                        </div>
                                        <div>
                                            <dt>Local status</dt>
                                            <dd>{statusLabel(selectedTicket.status)}</dd>
                                        </div>
                                        <div>
                                            <dt>Source status</dt>
                                            <dd>{selectedTicket.sourceState}</dd>
                                        </div>
                                        <div>
                                            <dt>Reported</dt>
                                            <dd>{new Date(selectedTicket.sourceCreatedAt).toLocaleDateString()}</dd>
                                        </div>
                                        <div>
                                            <dt>Labels</dt>
                                            <dd>
                                                {selectedTicket.labels.length ? selectedTicket.labels.join(', ') : 'None'}
                                            </dd>
                                        </div>
                                    </dl>
                                    <a
                                        className="support-source-link"
                                        href={selectedTicket.sourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        View original GitHub issue
                                        <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" />
                                    </a>
                                </>
                            )}

                            <p className="support-local-status-note">
                                {editMessage || 'Edits affect only the local Support record, not the source GitHub issue.'}
                            </p>
                        </>
                    ) : (
                        <div className="support-detail-empty">
                            <i className="fa-regular fa-life-ring" aria-hidden="true" />
                            <p>Select a ticket to review its details.</p>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
