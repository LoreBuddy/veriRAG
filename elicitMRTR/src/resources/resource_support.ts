import {
    McpServer,
    ResourceNotFoundError,
    ResourceTemplate,
} from "@modelcontextprotocol/server";
import {
    SupportApiError,
    type SupportApi,
} from "../api/support-api.js";

export function registerResources(server: McpServer, supportApi: SupportApi) {
    server.registerResource(
        "queue-summary",
        "support://queue-summary",
        {
            description: "Read-only summary of the support ticket queue.",
            mimeType: "application/json",
            cacheHint: { ttlMs: 60_000, cacheScope: "private" },
        },
        async () => ({
            contents: [{
                uri: "support://queue-summary",
                mimeType: "application/json",
                text: JSON.stringify(await supportApi.getQueueSummary(), null, 2),
            }],
        }),
    );

    server.registerResource(
        "ticket-lookup",
        new ResourceTemplate("support://tickets/{id}", { list: undefined }),
        {
            description: "Read a support ticket by its exact ID.",
            mimeType: "application/json",
            cacheHint: { ttlMs: 30_000, cacheScope: "private" },
        },
        async (uri, variables) => {
            const id = String(variables.id);

            try {
                const ticket = await supportApi.getTicket(id);
                return {
                    contents: [{
                        uri: uri.href,
                        mimeType: "application/json",
                        text: JSON.stringify(ticket, null, 2),
                    }],
                };
            } catch (error) {
                if (error instanceof SupportApiError && error.status === 404) {
                    throw new ResourceNotFoundError(
                        uri.href,
                        `Ticket ${id} was not found.`,
                    );
                }

                throw error;
            }
        },
    );
}