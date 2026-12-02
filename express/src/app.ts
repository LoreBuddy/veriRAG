// src/app.ts
import express, { type Express } from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";

import { wikiRouter } from "./routes/route_wiki.ts";
import { supportRouter } from "./routes/route_support.ts";
import { errorHandler } from "./middleware/errorHandler.ts";
import { openapiSpec } from "./config/openapi.ts";

const defaultCorsOrigins =
    process.env.NODE_ENV === "production"
        ? ["https://dividend-ai.ca"]
        : ["https://dividend-ai.ca", "http://localhost:3000", "http://localhost:5173"];
const corsOrigins =
    process.env.CORS_ORIGINS === undefined
        ? defaultCorsOrigins
        : process.env.CORS_ORIGINS.split(",").map((origin) => origin.trim());

if (corsOrigins.length === 0 || corsOrigins.some((origin) => origin.length === 0)) {
    throw new Error("CORS_ORIGINS must be a comma-separated list of allowed origins.");
}

export const app: Express = express();
app.use(
    cors({
        origin: corsOrigins,
        methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
        maxAge: 600,
    })
);
app.use(express.json());
app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.use("/nodes", wikiRouter);
app.use("/support", supportRouter);
app.use(errorHandler);
app.get("/openapi.json", (_req, res) => res.json(openapiSpec));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapiSpec));