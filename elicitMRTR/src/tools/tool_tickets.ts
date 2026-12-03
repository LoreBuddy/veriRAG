import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
// import * as svc from "../support-service.js";
import {SupportApiError,TICKET_PRIORITIES,TICKET_STATUSES,type SupportApi,} from "../api/support-api.js";

import { requireScope, type AppContext } from "../auth.js";
import { json, toolError } from "../responses.js";

// const Status = z.enum(["open", "in_progress", "resolved"]);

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
                pageSize: z.number().int().min(1).max(100).default(25),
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
}