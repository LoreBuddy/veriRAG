import { serve } from "@hono/node-server";
import app from "./http.ts";

const port = Number(process.env.PORT) || 3000;
serve({ fetch: app.fetch, port, hostname: "0.0.0.0" });
console.log(`MCP listening on ${port}`);