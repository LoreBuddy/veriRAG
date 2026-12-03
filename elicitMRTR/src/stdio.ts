import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server.js";

const server = createServer();

async function run() {
    try {
        await serveStdio(()=>server, {legacy: "serve"});
    } catch (error) {
        console.error("Error running server:", error);
    }
}
run().catch(console.error);