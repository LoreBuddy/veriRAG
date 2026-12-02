import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
import { app } from "./app.ts";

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
