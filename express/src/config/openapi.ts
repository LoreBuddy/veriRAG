// src/docs/openapi.ts
import { OpenAPIRegistry, OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import { z } from "@/config/zod.ts";
import {
    IdParamsSchema, ListNodesQuerySchema, CreateNodeBodySchema,
    UpdateNodeBodySchema, KnowledgeNodeSchema, KnowledgeNodeTreeSchema, ErrorSchema,
} from "@/schemas/schema_wiki.ts";
import {
    ListSupportTicketsQuerySchema, SupportTicketSchema, SupportTicketPageSchema,
    QueueSummarySchema, UpdateSupportTicketBodySchema,
} from "@/schemas/schema_support.ts";

const registry = new OpenAPIRegistry();
registry.registerComponent("securitySchemes", "SupportWriteToken", {
    type: "http",
    scheme: "bearer",
});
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
    method: "put", path: "/nodes/{id}", tags: ["Nodes"], summary: "Update a node's name and content",
    request: {
        params: IdParamsSchema,
        body: { content: { "application/json": { schema: UpdateNodeBodySchema } } },
    },
    responses: {
        200: json(KnowledgeNodeSchema, "Updated node"),
        400: err("Validation failed"),
        404: err("Node not found"),
    },
});

registry.registerPath({
    method: "delete", path: "/nodes/{id}", tags: ["Nodes"], summary: "Delete a leaf node",
    request: { params: IdParamsSchema },
    responses: {
        200: json(z.object({ deleted: KnowledgeNodeSchema }), "Deleted"),
        404: err("Not found"), 409: err("Node has children"),
    },
});

registry.registerPath({
    method: "get", path: "/support/tickets", tags: ["Support"], summary: "List support tickets",
    request: { query: ListSupportTicketsQuerySchema },
    responses: { 200: json(SupportTicketPageSchema, "Paged issue-backed support tickets"), 400: err("Invalid query") },
});

registry.registerPath({
    method: "get", path: "/support/queue-summary", tags: ["Support"], summary: "Summarize the support queue",
    responses: { 200: json(QueueSummarySchema, "Current local ticket status counts") },
});

registry.registerPath({
    method: "get", path: "/support/tickets/{id}", tags: ["Support"], summary: "Get a support ticket",
    request: { params: IdParamsSchema },
    responses: { 200: json(SupportTicketSchema, "Ticket details"), 404: err("Ticket not found") },
});

registry.registerPath({
    method: "patch", path: "/support/tickets/{id}", tags: ["Support"], summary: "Update a local support ticket",
    security: [{ SupportWriteToken: [] }],
    request: {
        params: IdParamsSchema,
        body: { content: { "application/json": { schema: UpdateSupportTicketBodySchema } } },
    },
    responses: {
        200: json(SupportTicketSchema, "Updated ticket"),
        400: err("Invalid update"),
        401: err("Invalid write token"),
        404: err("Ticket not found"),
        503: err("Ticket editing is not configured"),
    },
});

export const openapiSpec = new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: "3.0.3",
    info: { title: "veriWiki API", version: "1.0.0" },
    servers: [{
        url: process.env.API_BASE_URL || "http://localhost:3000"
    }],
});