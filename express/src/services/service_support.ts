import { HttpError } from "../errors.ts";
import {
    SupportTicketModel,
    type SupportTicket,
} from "../models/model_support.ts";
import type { TicketPriority, TicketStatus, TicketUpdate } from "../support/ticket_types.ts";

export interface TicketFilters {
    query?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
}

export interface TicketPageQuery extends TicketFilters {
    page: number;
    pageSize: number;
}

type SupportQueryFilter = {
    status?: TicketStatus;
    priority?: TicketPriority;
    $or?: Array<
        | { title: RegExp }
        | { description: RegExp }
        | { sourceRepository: RegExp }
        | { labels: RegExp }
    >;
};

function buildFilter(filters: TicketFilters): SupportQueryFilter {
    const filter: SupportQueryFilter = {};
    if (filters.status) filter.status = filters.status;
    if (filters.priority) filter.priority = filters.priority;

    const query = filters.query?.trim();
    if (query) {
        const literal = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const search = new RegExp(literal, "i");
        filter.$or = [
            { title: search },
            { description: search },
            { sourceRepository: search },
            { labels: search },
        ];
    }
    return filter;
}

export async function listTickets(input: TicketPageQuery) {
    const filter = buildFilter(input);
    const [tickets, total] = await Promise.all([
        SupportTicketModel.find(filter)
            .select("-_id")
            .sort({ sourceCreatedAt: -1, id: 1 })
            .skip((input.page - 1) * input.pageSize)
            .limit(input.pageSize)
            .lean(),
        SupportTicketModel.countDocuments(filter),
    ]);

    return {
        tickets,
        total,
        page: input.page,
        pageSize: input.pageSize,
        pageCount: Math.ceil(total / input.pageSize),
    };
}

export async function searchTickets(filters: TicketFilters, limit = 25) {
    return SupportTicketModel.find(buildFilter(filters))
        .select("-_id")
        .sort({ sourceCreatedAt: -1, id: 1 })
        .limit(Math.min(Math.max(limit, 1), 50))
        .lean();
}

export async function getTicket(id: string) {
    return SupportTicketModel.findOne({ id }).select("-_id").lean();
}

export async function updateTicket(id: string, changes: TicketUpdate) {
    if (Object.keys(changes).length === 1 && changes.status !== undefined) {
        return updateTicketStatus(id, changes.status);
    }

    return SupportTicketModel.findOneAndUpdate(
        { id },
        { $set: changes },
        { new: true, runValidators: true }
    )
        .select("-_id")
        .lean();
}

export async function updateTicketStatus(id: string, status: TicketStatus) {
    const updatedTicket = await SupportTicketModel.findOneAndUpdate(
        { id, status: { $ne: status } },
        { $set: { status } },
        { new: true, runValidators: true },
    )
        .select("-_id")
        .lean();

    if (updatedTicket) return updatedTicket;
    return SupportTicketModel.findOne({ id }).select("-_id").lean();
}

export async function getQueueSummary() {
    const [total, open, inProgress, resolved, highPriority] = await Promise.all([
        SupportTicketModel.countDocuments(),
        SupportTicketModel.countDocuments({ status: "open" }),
        SupportTicketModel.countDocuments({ status: "in_progress" }),
        SupportTicketModel.countDocuments({ status: "resolved" }),
        SupportTicketModel.countDocuments({ priority: "high" }),
    ]);

    return {
        total,
        open,
        in_progress: inProgress,
        resolved,
        high_priority: highPriority,
    };
}

export async function requireTicket(id: string) {
    const ticket = await getTicket(id);
    if (!ticket) throw new HttpError(404, "Ticket not found");
    return ticket;
}
