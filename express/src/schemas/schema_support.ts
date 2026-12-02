import { z } from "@/config/zod.ts";
import { SOURCE_STATES, TICKET_PRIORITIES, TICKET_STATUSES } from "@/support/ticket_types.ts";

export const ListSupportTicketsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(10),
    query: z.string().trim().max(100).optional(),
    status: z.enum(TICKET_STATUSES).optional(),
    priority: z.enum(TICKET_PRIORITIES).optional(),
});

export const IdParamsSchema = z.object({
    id: z.string().min(1).max(100),
});

export const UpdateSupportTicketBodySchema = z.object({
    title: z.string().trim().min(1).max(300).optional(),
    description: z.string().trim().min(1).max(300).optional(),
    priority: z.enum(TICKET_PRIORITIES).nullable().optional(),
    status: z.enum(TICKET_STATUSES).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one ticket field to update.",
});

export const SupportTicketSchema = z.object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    sourceRepository: z.string(),
    sourceUrl: z.string().url(),
    sourceState: z.enum(SOURCE_STATES),
    status: z.enum(TICKET_STATUSES),
    priority: z.enum(TICKET_PRIORITIES).nullable(),
    labels: z.array(z.string()),
    sourceCreatedAt: z.string().datetime(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
});

export const SupportTicketPageSchema = z.object({
    tickets: z.array(SupportTicketSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    pageCount: z.number().int().nonnegative(),
});

export const QueueSummarySchema = z.object({
    total: z.number().int().nonnegative(),
    open: z.number().int().nonnegative(),
    in_progress: z.number().int().nonnegative(),
    resolved: z.number().int().nonnegative(),
    high_priority: z.number().int().nonnegative(),
});

export type ListSupportTicketsQuery = z.infer<typeof ListSupportTicketsQuerySchema>;
export type UpdateSupportTicketBody = z.infer<typeof UpdateSupportTicketBodySchema>;
