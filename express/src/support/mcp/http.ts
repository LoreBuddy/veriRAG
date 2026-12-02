import {
    createMcpHandler,
    hostHeaderValidationResponse,
    requireBearerAuth,
} from "@modelcontextprotocol/server";
import { timingSafeEqual } from "node:crypto";
import { createSupportMcpServer } from "./server.ts";

const readToken = process.env.SUPPORT_MCP_READ_TOKEN;
const writeToken = process.env.SUPPORT_MCP_WRITE_TOKEN;

if (!readToken || !writeToken || readToken === writeToken) {
    throw new Error(
        "Set distinct SUPPORT_MCP_READ_TOKEN and SUPPORT_MCP_WRITE_TOKEN values before starting the HTTP MCP server."
    );
}

function matchesToken(candidate: string, expected: string): boolean {
    const candidateBytes = Buffer.from(candidate);
    const expectedBytes = Buffer.from(expected);
    return candidateBytes.length === expectedBytes.length && timingSafeEqual(candidateBytes, expectedBytes);
}

class InvalidSupportTokenError extends Error {}

const verifier = {
    async verifyAccessToken(token: string) {
        const scopes = matchesToken(token, readToken)
            ? ["tickets:read"]
            : matchesToken(token, writeToken)
                ? ["tickets:read", "tickets:write"]
                : null;
        if (!scopes) throw new InvalidSupportTokenError("Invalid bearer token");

        return {
            token,
            clientId: "veriRAG-support-local",
            scopes,
            expiresAt: Math.floor(Date.now() / 1000) + 3600,
        };
    },
};

const gate = requireBearerAuth({ verifier, requiredScopes: ["tickets:read"] });
const mcpHandler = createMcpHandler(createSupportMcpServer, { legacy: "reject" });

function invalidTokenResponse() {
    return new Response("Invalid token", {
        status: 401,
        headers: {
            "WWW-Authenticate": 'Bearer error="invalid_token", error_description="Invalid token"',
        },
    });
}

export default {
    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname !== "/mcp") return new Response("Not Found", { status: 404 });

        const hostValidation = hostHeaderValidationResponse(request, ["localhost", "127.0.0.1"]);
        if (hostValidation instanceof Response) return hostValidation;

        let authResult: Awaited<ReturnType<typeof gate>>;
        try {
            authResult = await gate(request);
        } catch (error) {
            if (error instanceof InvalidSupportTokenError) return invalidTokenResponse();
            throw error;
        }
        if (authResult instanceof Response) return authResult;

        return mcpHandler.fetch(request, { authInfo: authResult });
    },
};
