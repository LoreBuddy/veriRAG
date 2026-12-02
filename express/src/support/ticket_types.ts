export const TICKET_STATUSES = ["open", "in_progress", "resolved"] as const;
export const TICKET_PRIORITIES = ["low", "medium", "high"] as const;
export const SOURCE_STATES = ["open", "closed"] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type SourceState = (typeof SOURCE_STATES)[number];

export interface TicketUpdate {
    title?: string;
    description?: string;
    priority?: TicketPriority | null;
    status?: TicketStatus;
}
