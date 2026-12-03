export const TICKET_STATUSES = ["open", "in_progress", "resolved"] as const;
export const TICKET_PRIORITIES = ["low", "medium", "high"] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export interface SupportTicket {
    id: string;
    title: string;
    description: string;
    sourceRepository: string;
    sourceUrl: string;
    sourceState: "open" | "closed";
    status: TicketStatus;
    priority: TicketPriority | null;
    labels: string[];
    sourceCreatedAt: string;
    createdAt: string;
    updatedAt: string;
}

export interface TicketPage {
    tickets: SupportTicket[];
    total: number;
    page: number;
    pageSize: number;
    pageCount: number;
}

export interface QueueSummary {
    total: number;
    open: number;
    in_progress: number;
    resolved: number;
    high_priority: number;
}

export interface TicketSearch {
    query?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
    page?: number;
    pageSize?: number;
}

export interface SupportApi {
    searchTickets(filters?: TicketSearch): Promise<TicketPage>;
    getTicket(id: string): Promise<SupportTicket>;
    getQueueSummary(): Promise<QueueSummary>;
}

export class SupportApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = "SupportApiError";
    }
}

export class ExpressSupportApiClient implements SupportApi {
    private readonly baseUrl: URL;

    constructor(
        baseUrl = process.env.SUPPORT_API_BASE_URL,
        private readonly fetcher: typeof fetch = fetch,
    ) {
        if (!baseUrl) {
            throw new Error("SUPPORT_API_BASE_URL is not configured.");
        }

        this.baseUrl = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
    }

    async searchTickets(filters: TicketSearch = {}): Promise<TicketPage> {
        const params = new URLSearchParams({
            page: String(filters.page ?? 1),
            pageSize: String(filters.pageSize ?? 25),
        });

        if (filters.query) params.set("query", filters.query);
        if (filters.status) params.set("status", filters.status);
        if (filters.priority) params.set("priority", filters.priority);

        return this.request(`/support/tickets?${params}`);
    }

    getTicket(id: string): Promise<SupportTicket> {
        return this.request(`/support/tickets/${encodeURIComponent(id)}`);
    }

    getQueueSummary(): Promise<QueueSummary> {
        return this.request("/support/queue-summary");
    }

    private async request<T>(path: string): Promise<T> {
        const url = new URL(path.replace(/^\/+/, ""), this.baseUrl);
        const response = await this.fetcher(url, {
            headers: { accept: "application/json" },
            signal: AbortSignal.timeout(15_000),
        });

        if (!response.ok) {
            const detail = await response.text();
            throw new SupportApiError(
                response.status,
                `Support API request failed (${response.status}): ${detail || response.statusText}`,
            );
        }

        return await response.json() as T;
    }
}