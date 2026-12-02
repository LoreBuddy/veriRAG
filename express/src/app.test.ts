import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
import { app } from "./app.ts";
import { updateTicket as updateSupportTicket } from "./support/mcp/api_client.ts";

let server: ReturnType<typeof app.listen>;
let baseUrl: string;

before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
    await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
    });
});

test("allows the production frontend origin and handles API preflight", async () => {
    const response = await fetch(`${baseUrl}/health`, {
        headers: { Origin: "https://dividend-ai.ca" },
    });
    assert.equal(response.headers.get("access-control-allow-origin"), "https://dividend-ai.ca");

    const preflight = await fetch(`${baseUrl}/nodes?parentId=null`, {
        method: "OPTIONS",
        headers: {
            Origin: "https://dividend-ai.ca",
            "Access-Control-Request-Method": "GET",
        },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "https://dividend-ai.ca");
    assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /GET/);
});

test("does not grant CORS access to unlisted origins", async () => {
    const response = await fetch(`${baseUrl}/health`, {
        headers: { Origin: "https://untrusted.example" },
    });
    assert.equal(response.headers.has("access-control-allow-origin"), false);
});

test("validates Support pagination before querying the ticket database", async () => {
    const response = await fetch(`${baseUrl}/support/tickets?page=0`);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, "Validation failed");
});

test("protects Support ticket updates and validates the edit payload", async () => {
    const previousToken = process.env.SUPPORT_API_WRITE_TOKEN;
    process.env.SUPPORT_API_WRITE_TOKEN = "test-support-write-token";
    try {
        const unauthorized = await fetch(`${baseUrl}/support/tickets/sdk-test`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "resolved" }),
        });
        assert.equal(unauthorized.status, 401);

        const invalid = await fetch(`${baseUrl}/support/tickets/sdk-test`, {
            method: "PATCH",
            headers: {
                Authorization: "Bearer test-support-write-token",
                "Content-Type": "application/json",
            },
            body: JSON.stringify({}),
        });
        assert.equal(invalid.status, 400);
        assert.equal((await invalid.json()).error, "Validation failed");
    } finally {
        if (previousToken === undefined) delete process.env.SUPPORT_API_WRITE_TOKEN;
        else process.env.SUPPORT_API_WRITE_TOKEN = previousToken;
    }
});

test("MCP updates call the protected Support REST API", async () => {
    const previousToken = process.env.SUPPORT_API_WRITE_TOKEN;
    const previousFetch = globalThis.fetch;
    process.env.SUPPORT_API_WRITE_TOKEN = "test-support-write-token";
    let requestUrl = "";
    let requestInit: RequestInit | undefined;
    globalThis.fetch = async (input, init) => {
        requestUrl = String(input);
        requestInit = init;
        return new Response(JSON.stringify({ id: "sdk-123", status: "resolved" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
        });
    };

    try {
        const ticket = await updateSupportTicket("sdk-123", { status: "resolved" });
        assert.equal(ticket.id, "sdk-123");
        assert.equal(new URL(requestUrl).pathname, "/support/tickets/sdk-123");
        assert.equal(requestInit?.method, "PATCH");
        assert.equal(new Headers(requestInit?.headers).get("authorization"), "Bearer test-support-write-token");
        assert.deepEqual(JSON.parse(String(requestInit?.body)), { status: "resolved" });
    } finally {
        globalThis.fetch = previousFetch;
        if (previousToken === undefined) delete process.env.SUPPORT_API_WRITE_TOKEN;
        else process.env.SUPPORT_API_WRITE_TOKEN = previousToken;
    }
});
