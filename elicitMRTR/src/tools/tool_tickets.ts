import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import * as svc from "../support-service.js";
import { requireScope, type AppContext } from "../auth.js";
import { json, toolError } from "../responses.js";

const Status = z.enum(["open", "in_progress", "resolved"]);

export function registerTicketTools(server: McpServer) {
    server.registerTool("search_tickets", {
        description: "Search for support tickets by query, status, or priority.",
        annotations: { readOnlyHint: true },
        inputSchema: z.object({
            query: z.string().optional().describe("Text to search in the ticket title"),
            status: Status.optional(),
            priority: z.enum(["low", "medium", "high"]).optional(),
        }),
    }, async ({ query, status, priority }) =>
        json(svc.searchTickets(query, status, priority)));

    server.registerTool("get_ticket", {
        description: "Retrieve a specific support ticket by its exact ID.",
        annotations: { readOnlyHint: true },
        inputSchema: z.object({
            id: z.string().describe("The exact ticket ID (e.g., T-100)")
        }),
    }, async ({ id }) => {
        const ticket = svc.getTicket(id);
        return ticket ? json(ticket) : toolError(`Ticket ID ${id} not found.`);
    });

    server.registerTool("update_ticket_status", {
        description: "Update the status of a specific support ticket. Requires tickets:write.",
        annotations: { destructiveHint: true },
        inputSchema: z.object({
            id: z.string().describe("The exact ticket ID (e.g., T-100)"),
            status: Status
        }),
    }, async ({ id, status }, ctx: AppContext) => {
        requireScope(ctx, "tickets:write");
        const updated = svc.updateTicketStatus(id, status);
        return updated ? json(updated) : toolError(`Cannot update. Ticket ${id} not found.`);
    });
}