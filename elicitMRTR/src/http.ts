// src/http.ts
import { createMcpHandler, hostHeaderValidationResponse } from "@modelcontextprotocol/server";
import { createServer } from "./server.js";
import { authenticate, metadataPath, protectedResourceMetadataResponse } from "./oauth21/auth.js";

const mcpHandler = createMcpHandler(() => createServer());
const metadataPaths = new Set([metadataPath, "/.well-known/oauth-protected-resource"]);
const allowedHosts = ["localhost", "127.0.0.1", "elicitmrtr.onrender.com", process.env.RENDER_EXTERNAL_HOSTNAME,
    ...(process.env.ALLOWED_HOSTS?.split(",") ?? [])].filter((h): h is string => Boolean(h));

// Example using standard Web Fetch API (e.g., Cloudflare Workers, Bun, Deno)
export default {
    async fetch(request: Request) {
        const url = new URL(request.url);
        if (url.pathname === "/health") return new Response("ok");
        if (metadataPaths.has(url.pathname)) return protectedResourceMetadataResponse();

        if (url.pathname === "/mcp") {

            // Perform essential host header validation
            const hostValidation = hostHeaderValidationResponse(request, allowedHosts);
            if (hostValidation instanceof Response) { return hostValidation }

            const auth = await authenticate(request);
            if (auth instanceof Response) {
                console.warn("MCP authentication rejected", {
                    status: auth.status,
                    authorizationHeaderPresent: request.headers.has("authorization"),
                    challenge: auth.headers.get("www-authenticate"),
                });
                return auth;
            }

            return mcpHandler.fetch(request, {authInfo: auth});
        }
        return new Response("Not Found", { status: 404 });
    }
};