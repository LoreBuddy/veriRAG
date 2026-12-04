import { z } from "zod";

export const TICKET_STATUSES = ["open", "in_progress", "resolved"] as const;
export const TICKET_PRIORITIES = ["low", "medium", "high"] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const SupportTicketSchema = z.object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    sourceRepository: z.string(),
    sourceUrl: z.string().url(),
    sourceState: z.enum(["open", "closed"]),
    status: z.enum(TICKET_STATUSES),
    priority: z.enum(TICKET_PRIORITIES).nullable(),
    labels: z.array(z.string()),
    sourceCreatedAt: z.string().datetime(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
});

export type SupportTicket = z.infer<typeof SupportTicketSchema>;

export const TicketPageSchema = z.object({
    tickets: z.array(SupportTicketSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    pageCount: z.number().int().nonnegative(),
});

export type TicketPage = z.infer<typeof TicketPageSchema>;

export const QueueSummarySchema = z.object({
    total: z.number().int().nonnegative(),
    open: z.number().int().nonnegative(),
    in_progress: z.number().int().nonnegative(),
    resolved: z.number().int().nonnegative(),
    high_priority: z.number().int().nonnegative(),
});

export type QueueSummary = z.infer<typeof QueueSummarySchema>;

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
            pageSize: String(filters.pageSize ?? 7),
        });

        if (filters.query) params.set("query", filters.query);
        if (filters.status) params.set("status", filters.status);
        if (filters.priority) params.set("priority", filters.priority);

        return this.request(`/support/tickets?${params}`, TicketPageSchema);
    }

    getTicket(id: string): Promise<SupportTicket> {
        return this.request(
            `/support/tickets/${encodeURIComponent(id)}`,
            SupportTicketSchema,
        );
    }

    getQueueSummary(): Promise<QueueSummary> {
        return this.request("/support/queue-summary", QueueSummarySchema);
    }

    private async request<T>(path: string, schema: z.ZodType<T>): Promise<T> {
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

        const payload: unknown = await response.json();
        return schema.parse(payload);
    }
}