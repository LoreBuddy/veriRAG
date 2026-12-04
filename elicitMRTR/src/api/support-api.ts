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
    updateTicketStatus(id: string, status: TicketStatus): Promise<SupportTicket>;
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

const MAX_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 250;
const MAX_RETRY_DELAY_MS = 2_000;
const MAX_RETRY_AFTER_MS = 30_000;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const MAX_CONCURRENT_REQUESTS = 5;

class ConcurrencyLimiter {
    private active = 0;
    private readonly waiters: Array<() => void> = [];

    constructor(private readonly limit: number) {}

    async run<T>(operation: () => Promise<T>): Promise<T> {
        await this.acquire();
        try {
            return await operation();
        } finally {
            this.release();
        }
    }

    private acquire(): Promise<void> {
        if (this.active < this.limit) {
            this.active += 1;
            return Promise.resolve();
        }

        return new Promise((resolve) => this.waiters.push(resolve));
    }

    private release(): void {
        const next = this.waiters.shift();
        if (next) {
            next();
        } else {
            this.active -= 1;
        }
    }
}

const supportApiRequestLimiter = new ConcurrencyLimiter(MAX_CONCURRENT_REQUESTS);

function waitForRetry(delayMs: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, delayMs));
}

function isRetryableNetworkError(error: unknown): boolean {
    return error instanceof TypeError ||
        (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name));
}

function retryAfterMs(value: string | null): number | undefined {
    if (!value) return undefined;

    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds >= 0) {
        return seconds * 1_000;
    }

    const timestamp = Date.parse(value);
    return Number.isNaN(timestamp) ? undefined : Math.max(0, timestamp - Date.now());
}

function backoffMs(attempt: number): number {
    const upperBound = Math.min(
        MAX_RETRY_DELAY_MS,
        BASE_RETRY_DELAY_MS * (2 ** (attempt - 1)),
    );
    return Math.random() * upperBound;
}

export class ExpressSupportApiClient implements SupportApi {
    private readonly baseUrl: URL;

    constructor(
        baseUrl = process.env.SUPPORT_API_BASE_URL,
        private readonly fetcher: typeof fetch = fetch,
        private readonly wait: (delayMs: number) => Promise<void> = waitForRetry,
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

    async updateTicketStatus(id: string, status: TicketStatus): Promise<SupportTicket> {
        const writeToken = process.env.SUPPORT_API_WRITE_TOKEN;
        if (!writeToken) {
            throw new Error("SUPPORT_API_WRITE_TOKEN is not configured.");
        }

        return this.request(
            `/support/tickets/${encodeURIComponent(id)}`,
            SupportTicketSchema,
            {
                method: "PATCH",
                headers: {
                    authorization: `Bearer ${writeToken}`,
                    "content-type": "application/json",
                },
                body: JSON.stringify({ status }),
            },
            false,
        );
    }

    getQueueSummary(): Promise<QueueSummary> {
        return this.request("/support/queue-summary", QueueSummarySchema);
    }

    private async request<T>(
        path: string,
        schema: z.ZodType<T>,
        init: RequestInit = {},
        retryable = true,
    ): Promise<T> {
        const url = new URL(path.replace(/^\/+/, ""), this.baseUrl);
        if (!retryable) {
            return this.parseResponse(await this.fetchOnce(url, init), schema);
        }

        let attempt = 0;

        while (true) {
            attempt += 1;
            let response: Response;

            try {
                response = await this.fetchOnce(url, init);
            } catch (error) {
                if (!isRetryableNetworkError(error) || attempt >= MAX_ATTEMPTS) {
                    throw error;
                }

                await this.wait(backoffMs(attempt));
                continue;
            }

            if (response.ok) {
                return this.parseResponse(response, schema);
            }

            const retryAfter = response.status === 429
                ? retryAfterMs(response.headers.get("retry-after"))
                : undefined;

            if (
                !RETRYABLE_STATUSES.has(response.status) ||
                attempt >= MAX_ATTEMPTS ||
                (retryAfter !== undefined && retryAfter > MAX_RETRY_AFTER_MS)
            ) {
                const detail = await response.text();
                throw new SupportApiError(
                    response.status,
                    `Support API request failed (${response.status}): ${detail || response.statusText}`,
                );
            }

            const delayMs = response.status === 429
                ? retryAfter ?? backoffMs(attempt)
                : backoffMs(attempt);

            await response.body?.cancel();
            await this.wait(delayMs);
        }
    }

    private fetchOnce(url: URL, init: RequestInit): Promise<Response> {
        const headers = new Headers(init.headers);
        if (!headers.has("accept")) headers.set("accept", "application/json");

        return supportApiRequestLimiter.run(() =>
            this.fetcher(url, {
                ...init,
                headers,
                signal: AbortSignal.timeout(15_000),
            }),
        );
    }

    private async parseResponse<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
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