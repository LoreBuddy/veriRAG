import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
import { app } from "./app.ts";
import { WikiNodeModel } from "./models/model_wiki.ts";
import { SupportTicketModel } from "./models/model_support.ts";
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

test("validates knowledge node updates before querying the database", async () => {
    const response = await fetch(`${baseUrl}/nodes/507f1f77bcf86cd799439011`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, "Validation failed");
});

test("updates a knowledge node and returns the persisted representation", async (t) => {
    const nodeId = "507f1f77bcf86cd799439011";
    const updatedNode = {
        _id: nodeId,
        parentId: "507f1f77bcf86cd799439010",
        level: 4,
        name: "Updated article",
        icon: null,
        content: "Updated content",
        tag: null,
        sortOrder: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
    };
    const update = t.mock.method(
        WikiNodeModel,
        "findByIdAndUpdate",
        (() => ({ lean: async () => updatedNode })) as typeof WikiNodeModel.findByIdAndUpdate
    );

    const response = await fetch(`${baseUrl}/nodes/${nodeId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: updatedNode.name, content: updatedNode.content }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), updatedNode);
    assert.equal(String(update.mock.calls[0].arguments[0]), nodeId);
    assert.deepEqual(update.mock.calls[0].arguments[1], {
        $set: { name: updatedNode.name, content: updatedNode.content },
    });
    assert.equal(update.mock.calls[0].arguments[2]?.runValidators, true);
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

test("replaying a status update does not write or advance updatedAt", async (t) => {
    const previousToken = process.env.SUPPORT_API_WRITE_TOKEN;
    process.env.SUPPORT_API_WRITE_TOKEN = "test-support-write-token";
    const storedTicket = {
        id: "sdk-123",
        title: "Test ticket",
        description: "Test description",
        sourceRepository: "typescript-sdk",
        sourceUrl: "https://example.test/issues/sdk-123",
        sourceState: "open",
        status: "open",
        priority: null,
        labels: [],
        sourceCreatedAt: "2026-01-01T00:00:00.000Z",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
    };
    let persistedStatus = storedTicket.status;
    let persistedUpdatedAt = storedTicket.updatedAt;
    let writes = 0;
    const conditionalUpdate = t.mock.method(
        SupportTicketModel,
        "findOneAndUpdate",
        (() => ({
            select: () => ({
                lean: async () => {
                    if (persistedStatus === "resolved") return null;
                    persistedStatus = "resolved";
                    persistedUpdatedAt = "2026-01-03T00:00:00.000Z";
                    writes += 1;
                    return {
                        ...storedTicket,
                        status: persistedStatus,
                        updatedAt: persistedUpdatedAt,
                    };
                },
            }),
        })) as unknown as typeof SupportTicketModel.findOneAndUpdate,
    );
    const readCurrentTicket = t.mock.method(
        SupportTicketModel,
        "findOne",
        (() => ({
            select: () => ({
                lean: async () => ({
                    ...storedTicket,
                    status: persistedStatus,
                    updatedAt: persistedUpdatedAt,
                }),
            }),
        })) as unknown as typeof SupportTicketModel.findOne,
    );

    try {
        const request = () => fetch(`${baseUrl}/support/tickets/sdk-123`, {
            method: "PATCH",
            headers: {
                Authorization: "Bearer test-support-write-token",
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ status: "resolved" }),
        });

        const firstResponse = await request();
        const replayResponse = await request();

        assert.equal(firstResponse.status, 200);
        assert.equal(replayResponse.status, 200);
        const firstTicket = await firstResponse.json();
        const replayTicket = await replayResponse.json();
        assert.deepEqual(firstTicket, replayTicket);
        assert.equal(firstTicket.status, "resolved");
        assert.equal(firstTicket.updatedAt, "2026-01-03T00:00:00.000Z");
        assert.equal(writes, 1);
        assert.equal(conditionalUpdate.mock.callCount(), 2);
        assert.equal(readCurrentTicket.mock.callCount(), 1);
        assert.deepEqual(conditionalUpdate.mock.calls[0].arguments[0], {
            id: "sdk-123",
            status: { $ne: "resolved" },
        });
        assert.deepEqual(conditionalUpdate.mock.calls[0].arguments[1], {
            $set: { status: "resolved" },
        });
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
