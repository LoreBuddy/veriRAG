import { McpServer } from "@modelcontextprotocol/server";
import { registerTicketTools } from "./tools/tool_tickets.js";
import { registerResources } from "./resources/resource_support.js";
import { registerPrompt } from "./prompts/prompt_triage.js";
import { ExpressSupportApiClient } from "./api/support-api.js";

export function createServer() {
    const server = new McpServer(
        { name: "SupportDesk", version: "1.0.0" },
        {
            instructions:
                "Use search_tickets before get_ticket unless the user already provided an exact ticket ID. " +
                "Only change a ticket's local status when explicitly asked. Repeating the same status has no additional effect. HTTP callers need tickets:write, and the server needs SUPPORT_API_WRITE_TOKEN; status changes do not affect the source issue.",
        },
    );

    const supportApi = new ExpressSupportApiClient();

    registerTicketTools(server, supportApi);
    registerResources(server, supportApi);
    registerPrompt(server, supportApi);

    return server;
}