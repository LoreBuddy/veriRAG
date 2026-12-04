import assert from "node:assert/strict";
import { test } from "node:test";
import { ExpressSupportApiClient } from "./support-api.js";

const ticket = {
    id: "ticket-123",
    title: "VPN access issue",
    description: "Cannot connect to the company VPN.",
    sourceRepository: "support",
    sourceUrl: "https://example.test/tickets/ticket-123",
    sourceState: "open",
    status: "open",
    priority: "medium",
    labels: ["network"],
    sourceCreatedAt: "2026-01-01T10:00:00.000Z",
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
};

function jsonResponse(body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
    });
}

test("searchTickets requests the selected page and preserves pagination metadata", async () => {
    const page = {
        tickets: [ticket],
        total: 3,
        page: 2,
        pageSize: 2,
        pageCount: 2,
    };
    let requestUrl: URL | undefined;
    const fetcher: typeof fetch = async (input) => {
        requestUrl = new URL(String(input));
        return jsonResponse(page);
    };
    const client = new ExpressSupportApiClient("https://support.example.test/", fetcher);

    const result = await client.searchTickets({
        query: "vpn",
        status: "in_progress",
        priority: "high",
        page: 2,
        pageSize: 2,
    });

    assert.ok(requestUrl);
    assert.equal(requestUrl.pathname, "/support/tickets");
    assert.equal(requestUrl.searchParams.get("page"), "2");
    assert.equal(requestUrl.searchParams.get("pageSize"), "2");
    assert.equal(requestUrl.searchParams.get("query"), "vpn");
    assert.equal(requestUrl.searchParams.get("status"), "in_progress");
    assert.equal(requestUrl.searchParams.get("priority"), "high");
    assert.deepEqual(result, page);
});

test("searchTickets defaults to the first page with seven tickets per page", async () => {
    let requestUrl: URL | undefined;
    const fetcher: typeof fetch = async (input) => {
        requestUrl = new URL(String(input));
        return jsonResponse({
            tickets: [],
            total: 0,
            page: 1,
            pageSize: 7,
            pageCount: 0,
        });
    };
    const client = new ExpressSupportApiClient("https://support.example.test/", fetcher);

    const result = await client.searchTickets();

    assert.ok(requestUrl);
    assert.equal(requestUrl.searchParams.get("page"), "1");
    assert.equal(requestUrl.searchParams.get("pageSize"), "7");
    assert.equal(result.page, 1);
    assert.equal(result.pageSize, 7);
    assert.equal(result.total, 0);
    assert.equal(result.pageCount, 0);
    assert.deepEqual(result.tickets, []);
});

test("API responses are rejected when they do not match their schemas", async () => {
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        async () => jsonResponse({}),
    );

    await assert.rejects(client.searchTickets(), { name: "ZodError" });
    await assert.rejects(client.getTicket("ticket-123"), { name: "ZodError" });
    await assert.rejects(client.getQueueSummary(), { name: "ZodError" });
});
