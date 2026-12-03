// src/server.ts
import { McpServer, ResourceNotFoundError, ResourceTemplate } from "@modelcontextprotocol/server";
import { z } from "zod";
import * as supportService from "../support-service.js";

export function registerResources(server: McpServer) {

    server.registerResource(
        "queue-summary",
        "support://queue-summary",
        {
            description: "Summary of the support queue",
            mimeType: "application/json",
            cacheHint: { ttlMs: 60000, cacheScope: "public" }
        },
        async () => {
            const summary = supportService.getQueueSummary();
            return {
                contents: [{
                    uri: "support://queue-summary",
                    mimeType: "application/json",
                    text: JSON.stringify(summary, null, 2)
                }]
            };
        }
    );

    server.registerResource(
        "ticket-lookup",
        new ResourceTemplate("support://tickets/{id}", { list: undefined }),
        {
            description: "Look up a support ticket by ID",
            mimeType: "application/json",
            cacheHint: { ttlMs: 30000, cacheScope: "private" }
        },
        async (uri, variables) => {
            const id = String(variables.id);
            const ticket = supportService.getTicket(id);
            if (!ticket) {
                throw new ResourceNotFoundError(uri.href, `Resource not found: Ticket ${id}`);
            }
            return {
                contents: [{
                    uri: uri.href,
                    mimeType: "application/json",
                    text: JSON.stringify(ticket, null, 2)
                }]
            };
        }
    );
   
}