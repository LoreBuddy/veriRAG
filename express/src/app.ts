// src/app.ts
import express, { type Express } from "express";
import swaggerUi from "swagger-ui-express";


import { wikiRouter } from "./routes/route_wiki.ts";
import { errorHandler } from "./middleware/errorHandler.ts";
import { openapiSpec } from "./config/openapi.ts";

export const app: Express = express();
app.use(express.json());
app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.use("/nodes", wikiRouter);
app.use(errorHandler);
app.get("/openapi.json", (_req, res) => res.json(openapiSpec));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapiSpec));