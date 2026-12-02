import { createServer } from "node:http";
import { connectDB, disconnectDB } from "../../db/mongoose.ts";
import mcpApp from "./http.ts";

const port = Number(process.env.SUPPORT_MCP_PORT ?? 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SUPPORT_MCP_PORT must be a valid TCP port.");
}

async function readBody(request: import("node:http").IncomingMessage) {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
}

async function main() {
    await connectDB(console.error);
    const server = createServer(async (nodeRequest, nodeResponse) => {
        try {
            const host = nodeRequest.headers.host ?? `localhost:${port}`;
            const url = new URL(nodeRequest.url ?? "/", `http://${host}`);
            const headers = new Headers();
            for (const [key, value] of Object.entries(nodeRequest.headers)) {
                if (Array.isArray(value)) headers.set(key, value.join(", "));
                else if (value !== undefined) headers.set(key, value);
            }

            const method = nodeRequest.method ?? "GET";
            const body = method === "GET" || method === "HEAD" ? undefined : await readBody(nodeRequest);
            const request = new Request(url, {
                method,
                headers,
                body: body && body.length > 0 ? body : undefined,
            });
            const response = await mcpApp.fetch(request);
            nodeResponse.statusCode = response.status;
            response.headers.forEach((value, key) => nodeResponse.setHeader(key, value));
            nodeResponse.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
            console.error("Support MCP HTTP request failed:", error);
            nodeResponse.statusCode = 500;
            nodeResponse.end("Internal Server Error");
        }
    });

    server.listen(port, "127.0.0.1", () => {
        console.error(`Support MCP HTTP server listening on http://127.0.0.1:${port}/mcp`);
    });

    const shutdown = async (signal: string) => {
        console.error(`${signal} received; stopping Support MCP HTTP server`);
        server.close(async (error) => {
            if (error) {
                console.error("Support MCP HTTP server shutdown failed:", error);
                process.exitCode = 1;
            }
            await disconnectDB();
        });
    };
    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error: unknown) => {
    console.error("Support MCP HTTP server failed:", error);
    process.exitCode = 1;
});
