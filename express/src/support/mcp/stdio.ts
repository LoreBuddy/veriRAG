import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { connectDB, disconnectDB } from "../../db/mongoose.ts";
import { createSupportMcpServer } from "./server.ts";

async function main() {
    await connectDB(console.error);
    const handle = serveStdio(createSupportMcpServer, { legacy: "reject" });
    try {
        await new Promise<void>((resolve, reject) => {
            const cleanup = () => {
                process.stdin.off("end", finish);
                process.stdin.off("close", finish);
                process.stdin.off("error", fail);
            };
            const finish = () => {
                cleanup();
                resolve();
            };
            const fail = (error: Error) => {
                cleanup();
                reject(error);
            };

            process.stdin.once("end", finish);
            process.stdin.once("close", finish);
            process.stdin.once("error", fail);
            if (process.stdin.readableEnded || process.stdin.destroyed) finish();
        });
    } finally {
        try {
            await handle.close();
        } finally {
            await disconnectDB();
        }
    }
}

main().catch((error: unknown) => {
    console.error("Support MCP stdio server failed:", error);
    process.exitCode = 1;
});
