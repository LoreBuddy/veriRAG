// src/server.ts
import { app } from "./app.ts";
import { env } from "./config/env.ts";
import { connectDB, disconnectDB } from "./db/mongoose.ts";

async function main() {
    await connectDB();
    const server = app.listen(env.port, () =>
        console.log(`Server running on http://localhost:${env.port}`)
    );

    const shutdown = async (signal: string) => {
        console.log(`${signal} received, shutting down`);
        server.close(async () => {
            await disconnectDB();
            process.exit(0);
        });
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}


main().catch((err) => {
    console.error("Startup failed:", err);
    process.exit(1);
});