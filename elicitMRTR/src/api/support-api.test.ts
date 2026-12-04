import assert from "node:assert/strict";
import { test } from "node:test";
import { ExpressSupportApiClient, SupportApiError } from "./support-api.js";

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

test("retries a transient server failure before succeeding", async () => {
    let calls = 0;
    const delays: number[] = [];
    const fetcher: typeof fetch = async () => {
        calls += 1;
        if (calls === 1) return new Response("temporarily unavailable", { status: 503 });
        return jsonResponse({
            total: 0,
            open: 0,
            in_progress: 0,
            resolved: 0,
            high_priority: 0,
        });
    };
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        fetcher,
        async (delayMs) => { delays.push(delayMs); },
    );

    const result = await client.getQueueSummary();

    assert.equal(result.total, 0);
    assert.equal(calls, 2);
    assert.equal(delays.length, 1);
    assert.ok(delays[0] >= 0 && delays[0] < 250);
});

test("retries a network failure before succeeding", async () => {
    let calls = 0;
    const delays: number[] = [];
    const fetcher: typeof fetch = async () => {
        calls += 1;
        if (calls === 1) throw new TypeError("fetch failed");
        return jsonResponse({
            total: 0,
            open: 0,
            in_progress: 0,
            resolved: 0,
            high_priority: 0,
        });
    };
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        fetcher,
        async (delayMs) => { delays.push(delayMs); },
    );

    await client.getQueueSummary();

    assert.equal(calls, 2);
    assert.equal(delays.length, 1);
});

test("retries rate limits after the server's Retry-After delay", async () => {
    let calls = 0;
    const delays: number[] = [];
    const fetcher: typeof fetch = async () => {
        calls += 1;
        if (calls === 1) {
            return new Response("rate limited", {
                status: 429,
                headers: { "retry-after": "2" },
            });
        }
        return jsonResponse({
            total: 0,
            open: 0,
            in_progress: 0,
            resolved: 0,
            high_priority: 0,
        });
    };
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        fetcher,
        async (delayMs) => { delays.push(delayMs); },
    );

    await client.getQueueSummary();

    assert.equal(calls, 2);
    assert.deepEqual(delays, [2_000]);
});

test("does not retry before an excessive Retry-After delay", async () => {
    let calls = 0;
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        async () => {
            calls += 1;
            return new Response("rate limited", {
                status: 429,
                headers: { "retry-after": "60" },
            });
        },
        async () => {},
    );

    await assert.rejects(
        client.getQueueSummary(),
        (error) => error instanceof SupportApiError && error.status === 429,
    );
    assert.equal(calls, 1);
});

test("does not retry permanent client errors", async () => {
    let calls = 0;
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        async () => {
            calls += 1;
            return new Response("bad request", { status: 400 });
        },
        async () => {},
    );

    await assert.rejects(
        client.getQueueSummary(),
        (error) => error instanceof SupportApiError && error.status === 400,
    );
    assert.equal(calls, 1);
});

test("stops after the maximum number of attempts", async () => {
    let calls = 0;
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        async () => {
            calls += 1;
            return new Response("temporarily unavailable", { status: 503 });
        },
        async () => {},
    );

    await assert.rejects(
        client.getQueueSummary(),
        (error) => error instanceof SupportApiError && error.status === 503,
    );
    assert.equal(calls, 3);
});

test("limits the number of concurrent Support API requests", async () => {
    let calls = 0;
    let active = 0;
    let maxActive = 0;
    let releaseRequests!: () => void;
    let resolveFiveStarted!: () => void;
    const requestGate = new Promise<void>((resolve) => { releaseRequests = resolve; });
    const fiveStarted = new Promise<void>((resolve) => { resolveFiveStarted = resolve; });
    const fetcher: typeof fetch = async () => {
        calls += 1;
        active += 1;
        maxActive = Math.max(maxActive, active);
        if (calls === 5) resolveFiveStarted();
        await requestGate;
        active -= 1;
        return jsonResponse({
            total: 0,
            open: 0,
            in_progress: 0,
            resolved: 0,
            high_priority: 0,
        });
    };
    const client = new ExpressSupportApiClient("https://support.example.test/", fetcher);

    const requests = Array.from({ length: 6 }, () => client.getQueueSummary());
    try {
        await fiveStarted;
        assert.equal(calls, 5);
        assert.equal(maxActive, 5);
    } finally {
        releaseRequests();
    }

    await Promise.all(requests);
    assert.equal(calls, 6);
    assert.equal(maxActive, 5);
});

test("updateTicketStatus sends a protected PATCH and validates the response", async () => {
    const previousToken = process.env.SUPPORT_API_WRITE_TOKEN;
    process.env.SUPPORT_API_WRITE_TOKEN = "test-support-write-token";
    let requestUrl = "";
    let requestInit: RequestInit | undefined;
    const fetcher: typeof fetch = async (input, init) => {
        requestUrl = String(input);
        requestInit = init;
        return jsonResponse({ ...ticket, status: "resolved" });
    };
    const client = new ExpressSupportApiClient("https://support.example.test/", fetcher);

    try {
        const updated = await client.updateTicketStatus("ticket-123", "resolved");

        assert.equal(updated.status, "resolved");
        assert.equal(new URL(requestUrl).pathname, "/support/tickets/ticket-123");
        assert.equal(requestInit?.method, "PATCH");
        assert.equal(
            new Headers(requestInit?.headers).get("authorization"),
            "Bearer test-support-write-token",
        );
        assert.equal(new Headers(requestInit?.headers).get("content-type"), "application/json");
        assert.deepEqual(JSON.parse(String(requestInit?.body)), { status: "resolved" });
    } finally {
        if (previousToken === undefined) delete process.env.SUPPORT_API_WRITE_TOKEN;
        else process.env.SUPPORT_API_WRITE_TOKEN = previousToken;
    }
});

test("updateTicketStatus fails explicitly when the write token is missing", async () => {
    const previousToken = process.env.SUPPORT_API_WRITE_TOKEN;
    delete process.env.SUPPORT_API_WRITE_TOKEN;
    let calls = 0;
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        async () => {
            calls += 1;
            return jsonResponse(ticket);
        },
    );

    try {
        await assert.rejects(
            client.updateTicketStatus("ticket-123", "resolved"),
            /SUPPORT_API_WRITE_TOKEN is not configured/,
        );
        assert.equal(calls, 0);
    } finally {
        if (previousToken === undefined) delete process.env.SUPPORT_API_WRITE_TOKEN;
        else process.env.SUPPORT_API_WRITE_TOKEN = previousToken;
    }
});

test("does not automatically retry status mutations", async () => {
    const previousToken = process.env.SUPPORT_API_WRITE_TOKEN;
    process.env.SUPPORT_API_WRITE_TOKEN = "test-support-write-token";
    let calls = 0;
    const client = new ExpressSupportApiClient(
        "https://support.example.test/",
        async () => {
            calls += 1;
            return new Response("temporarily unavailable", { status: 503 });
        },
        async () => {},
    );

    try {
        await assert.rejects(
            client.updateTicketStatus("ticket-123", "resolved"),
            (error) => error instanceof SupportApiError && error.status === 503,
        );
        assert.equal(calls, 1);
    } finally {
        if (previousToken === undefined) delete process.env.SUPPORT_API_WRITE_TOKEN;
        else process.env.SUPPORT_API_WRITE_TOKEN = previousToken;
    }
});
