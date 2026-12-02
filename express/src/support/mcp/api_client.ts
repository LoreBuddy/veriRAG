import type { TicketUpdate } from "../ticket_types.ts";

type TicketStatus = "open" | "in_progress" | "resolved";
type TicketPriority = "low" | "medium" | "high" | null;

export interface SupportTicket {
    id: string;
    title: string;
    description: string;
    sourceRepository: string;
    sourceUrl: string;
    sourceState: "open" | "closed";
    status: TicketStatus;
    priority: TicketPriority;
    labels: string[];
    sourceCreatedAt: string;
    createdAt: string;
    updatedAt: string;
}

interface TicketPage {
    tickets: SupportTicket[];
}

interface QueueSummary {
    total: number;
    open: number;
    in_progress: number;
    resolved: number;
    high_priority: number;
}

interface TicketSearch {
    query?: string;
    status?: TicketStatus;
    priority?: Exclude<TicketPriority, null>;
}

export class SupportApiError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = "SupportApiError";
        this.status = status;
    }
}

const apiBaseUrl = process.env.SUPPORT_API_BASE_URL ?? "http://127.0.0.1:3000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const baseUrl = apiBaseUrl.endsWith("/") ? apiBaseUrl : `${apiBaseUrl}/`;
    const url = new URL(path.replace(/^\/+/, ""), baseUrl);
    const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
        const detail = await response.text();
        throw new SupportApiError(
            response.status,
            `Support API request failed (${response.status}): ${detail || response.statusText}`
        );
    }

    return await response.json() as T;
}

export async function searchTickets(filters: TicketSearch, limit = 25) {
    const params = new URLSearchParams({
        page: "1",
        pageSize: String(Math.min(Math.max(limit, 1), 50)),
    });
    if (filters.query) params.set("query", filters.query);
    if (filters.status) params.set("status", filters.status);
    if (filters.priority) params.set("priority", filters.priority);

    const page = await request<TicketPage>(`/support/tickets?${params}`);
    return page.tickets;
}

export function getTicket(id: string) {
    return request<SupportTicket>(`/support/tickets/${encodeURIComponent(id)}`);
}

export function updateTicket(id: string, changes: TicketUpdate) {
    const writeToken = process.env.SUPPORT_API_WRITE_TOKEN;
    if (!writeToken) {
        throw new Error("Set SUPPORT_API_WRITE_TOKEN for the MCP server to update Support tickets.");
    }

    return request<SupportTicket>(`/support/tickets/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: {
            authorization: `Bearer ${writeToken}`,
            "content-type": "application/json",
        },
        body: JSON.stringify(changes),
    });
}

export function getQueueSummary() {
    return request<QueueSummary>("/support/queue-summary");
}
