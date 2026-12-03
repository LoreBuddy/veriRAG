// src/http.ts
import { createMcpHandler, hostHeaderValidationResponse } from "@modelcontextprotocol/server";
import { createServer } from "./server.js";

// createMcpHandler calls this factory for each HTTP request, so return a fresh
// McpServer instance. Shared app dependencies should live outside this factory.
const mcpHandler = createMcpHandler(() => createServer());

const allowedHosts = [
    "localhost",
    "127.0.0.1",
    "elicitmrtr.onrender.com",
    process.env.RENDER_EXTERNAL_HOSTNAME, // set automatically by Render
    ...(process.env.ALLOWED_HOSTS?.split(",") ?? []), // e.g. your custom domain
].filter((h): h is string => Boolean(h));

// Example using standard Web Fetch API (e.g., Cloudflare Workers, Bun, Deno)
export default {
    async fetch(request: Request) {
        const url = new URL(request.url);
        if (url.pathname === "/health") return new Response("ok");
        
        if (url.pathname === "/mcp") {

            // Perform essential host header validation
            const hostValidation = hostHeaderValidationResponse(request, ["api.supportdesk.com", "localhost", "127.0.0.1"]);
            if (hostValidation instanceof Response) {
                return hostValidation; // Returns 400 Bad Request if host header is invalid
            }

            return mcpHandler.fetch(request);
        }
        return new Response("Not Found", { status: 404 });
    }
};