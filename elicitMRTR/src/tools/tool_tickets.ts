import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { requireScope, type AppContext } from "../auth.js";
import {
    SupportApiError,
    TICKET_PRIORITIES,
    TICKET_STATUSES,
    type SupportApi,
} from "../api/support-api.js";
import { json, toolError } from "../responses.js";

export function registerTicketTools(server: McpServer, supportApi: SupportApi) {
    server.registerTool(
        "search_tickets",
        {
            description: "Search and page through support tickets by query, status, or priority.",
            annotations: { readOnlyHint: true },
            inputSchema: z.object({
                query: z.string().trim().max(100).optional(),
                status: z.enum(TICKET_STATUSES).optional(),
                priority: z.enum(TICKET_PRIORITIES).optional(),
                page: z.number().int().min(1).default(1),
                pageSize: z.number().int().min(1).max(100).default(7),
            }),
        },
        async ({ query, status, priority, page, pageSize }) =>
            json(await supportApi.searchTickets({ query, status, priority, page, pageSize })),
    );

    server.registerTool(
        "get_ticket",
        {
            description: "Retrieve a support ticket by its exact ID.",
            annotations: { readOnlyHint: true },
            inputSchema: z.object({
                id: z.string().trim().min(1).max(100),
            }),
        },
        async ({ id }) => {
            try {
                return json(await supportApi.getTicket(id));
            } catch (error) {
                if (error instanceof SupportApiError && error.status === 404) {
                    return toolError(`Ticket ${id} was not found.`);
                }

                throw error;
            }
        },
    );

    server.registerTool(
        "update_ticket_status",
        {
            description:
                "Update a ticket's local Support status; repeating the same status has no additional effect. This does not change the source issue. HTTP callers need tickets:write, and the server needs SUPPORT_API_WRITE_TOKEN.",
            annotations: { destructiveHint: true, idempotentHint: true },
            inputSchema: z.object({
                id: z.string().trim().min(1).max(100),
                status: z.enum(TICKET_STATUSES),
            }),
        },
        async ({ id, status }, context: AppContext | undefined) => {
            requireScope(context, "tickets:write");

            try {
                return json(await supportApi.updateTicketStatus(id, status));
            } catch (error) {
                if (error instanceof SupportApiError && error.status === 404) {
                    return toolError(`Ticket ${id} was not found.`);
                }

                throw error;
            }
        },
    );
}