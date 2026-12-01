// src/docs/openapi.ts
import { OpenAPIRegistry, OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import { z } from "@/config/zod.ts";
import {
    IdParamsSchema, ListNodesQuerySchema, CreateNodeBodySchema,
    KnowledgeNodeSchema, KnowledgeNodeTreeSchema, ErrorSchema,
} from "@/schemas/schema_wiki.ts";

const registry = new OpenAPIRegistry();
const json = <T extends z.ZodType>(schema: T, description: string) =>
    ({ description, content: { "application/json": { schema } } });
const err = (d: string) => json(ErrorSchema, d);

registry.registerPath({
    method: "get", path: "/nodes", tags: ["Nodes"], summary: "List nodes",
    request: { query: ListNodesQuerySchema },
    responses: { 200: json(z.array(KnowledgeNodeSchema), "Nodes sorted by sortOrder"), 400: err("Invalid query") },
});

registry.registerPath({
    method: "get", path: "/nodes/{id}", tags: ["Nodes"], summary: "Get a node",
    request: { params: IdParamsSchema },
    responses: { 200: json(KnowledgeNodeSchema, "The node"), 400: err("Invalid id"), 404: err("Not found") },
});

registry.registerPath({
    method: "get", path: "/nodes/{id}/children", tags: ["Nodes"], summary: "Direct children",
    request: { params: IdParamsSchema },
    responses: { 200: json(z.array(KnowledgeNodeSchema), "Children"), 400: err("Invalid id"), 404: err("Not found") },
});

registry.registerPath({
    method: "get", path: "/nodes/{id}/tree", tags: ["Nodes"], summary: "Node with nested descendants",
    request: { params: IdParamsSchema },
    responses: { 200: json(KnowledgeNodeTreeSchema, "Tree"), 400: err("Invalid id"), 404: err("Not found") },
});

registry.registerPath({
    method: "post", path: "/nodes", tags: ["Nodes"], summary: "Create a node (level derived from parent)",
    request: { body: { content: { "application/json": { schema: CreateNodeBodySchema } } } },
    responses: { 201: json(KnowledgeNodeSchema, "Created"), 400: err("Validation failed"), 404: err("Parent not found") },
});

registry.registerPath({
    method: "delete", path: "/nodes/{id}", tags: ["Nodes"], summary: "Delete a leaf node",
    request: { params: IdParamsSchema },
    responses: {
        200: json(z.object({ deleted: KnowledgeNodeSchema }), "Deleted"),
        404: err("Not found"), 409: err("Node has children"),
    },
});

export const openapiSpec = new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: "3.0.3",
    info: { title: "veriWiki API", version: "1.0.0" },
    servers: [{
        url: process.env.API_BASE_URL || "http://localhost:3000"
    }],
});