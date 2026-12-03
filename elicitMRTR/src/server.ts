import { McpServer } from "@modelcontextprotocol/server";
import { registerTicketTools } from "./tools/tool_tickets.js";
import { registerResources } from "./resources/resource_support.js";
import { registerPrompt } from "./prompts/prompt_triage.js";

export function createServer() {
    const server = new McpServer(
        { name: "SupportDesk", version: "1.0.0" },
        { instructions: "Use search_tickets before get_ticket unless the user already provided an exact ticket ID." },
    );

    registerTicketTools(server);
    registerResources(server);
    registerPrompt(server);
    return server;
}