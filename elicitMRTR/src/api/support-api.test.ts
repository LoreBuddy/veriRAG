import assert from "node:assert/strict";
import { test } from "node:test";
import { ExpressSupportApiClient } from "./support-api.js";

test("searchTickets requests the selected page and preserves pagination metadata", async () => {
    const page = {
        tickets: [],
        total: 3,
        page: 2,
        pageSize: 2,
        pageCount: 2,
    };
    let requestUrl: URL | undefined;
    const fetcher: typeof fetch = async (input) => {
        requestUrl = new URL(String(input));
        return new Response(JSON.stringify(page), {
            status: 200,
            headers: { "content-type": "application/json" },
        });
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
        return new Response(JSON.stringify({
            tickets: [],
            total: 0,
            page: 1,
            pageSize: 7,
            pageCount: 0,
        }), {
            status: 200,
            headers: { "content-type": "application/json" },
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
