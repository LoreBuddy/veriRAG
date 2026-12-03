// src/schemas/knowledgeNode.schema.ts
import { z } from "@/config/zod.ts";

export const ObjectIdSchema = z
    .string()
    .regex(/^[a-f0-9]{24}$/i, "Invalid ObjectId")
    .openapi({ example: "6b0ee1227c288f429e7a97ed" });

// ---- Requests ----
export const IdParamsSchema = z.object({
    id: ObjectIdSchema.openapi({ param: { name: "id", in: "path" } }),
});

export const ListNodesQuerySchema = z.object({
    parentId: z
        .union([z.literal("null"), ObjectIdSchema])
        .optional()
        .openapi({ description: 'Parent ObjectId, or "null" for root nodes' }),
    level: z.coerce.number().int().min(1).max(4).optional(),
    tag: z.string().max(50).optional(),
});

export const CreateNodeBodySchema = z
    .object({
        parentId: ObjectIdSchema.nullable().optional(),
        name: z.string().trim().min(1).max(200),
        icon: z.string().max(100).nullable().optional(),
        content: z.string().nullable().optional(),
        tag: z.string().max(50).nullable().optional(),
        sortOrder: z.number(),
    })
    .strict() // reject unknown fields, including "level" (it's computed from the parent)
    .openapi("CreateKnowledgeNode");

export const UpdateNodeBodySchema = z
    .object({
        name: z.string().trim().min(1).max(200),
        content: z.string().nullable(),
    })
    .strict()
    .openapi("UpdateKnowledgeNode");

// ---- Responses ----
export const KnowledgeNodeSchema = z
    .object({
        _id: ObjectIdSchema,
        parentId: ObjectIdSchema.nullable(),
        level: z.number().int().min(1).max(4),
        name: z.string(),
        icon: z.string().nullable(),
        content: z.string().nullable(),
        tag: z.string().nullable(),
        sortOrder: z.number(),
        createdAt: z.string().datetime(),
        updatedAt: z.string().datetime(),
    })
    .openapi("KnowledgeNode");

export const KnowledgeNodeTreeSchema = KnowledgeNodeSchema.extend({
    children: z.array(z.unknown()).openapi({ description: "Nested KnowledgeNodeTree nodes" }),
}).openapi("KnowledgeNodeTree");

export const ErrorSchema = z
    .object({ error: z.string(), details: z.unknown().optional() })
    .openapi("Error");

export type ListNodesQuery = z.infer<typeof ListNodesQuerySchema>;
export type CreateNodeBody = z.infer<typeof CreateNodeBodySchema>;
export type UpdateNodeBody = z.infer<typeof UpdateNodeBodySchema>;