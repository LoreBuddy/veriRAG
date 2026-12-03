// src/services/knowledgeNode.service.ts
import { Types, isValidObjectId } from "mongoose";
import { WikiNodeModel } from "../models/model_wiki.ts";
import { HttpError } from "../errors.ts";
import type { ListNodesQuery, CreateNodeBody, UpdateNodeBody } from "@/schemas/schema_wiki.ts";

const MAX_LEVEL = 4;

function toObjectId(id: string): Types.ObjectId {
    if (!isValidObjectId(id)) throw new HttpError(400, "Invalid id");
    return new Types.ObjectId(id);
}

// GET /nodes?parentId=...&level=...&tag=...
export async function listNodes(q: ListNodesQuery) {
    const filter: Record<string, unknown> = {};
    if (q.parentId !== undefined) {
        filter.parentId = q.parentId === "null" ? null : toObjectId(q.parentId);
    }
    if (q.level !== undefined) filter.level = q.level;   // number now, no Number() needed
    if (q.tag !== undefined) filter.tag = q.tag;
    return WikiNodeModel.find(filter).sort({ sortOrder: 1 }).lean();
}



// GET /nodes/:id
export async function getNodeById(id: string) {
    const node = await WikiNodeModel.findById(toObjectId(id)).lean();
    if (!node) throw new HttpError(404, "Node not found");
    return node;
}

// GET /nodes/:id/children
export async function getChildren(id: string) {
    await getNodeById(id); // 404 if the parent doesn't exist
    return WikiNodeModel.find({ parentId: toObjectId(id) }).sort({ sortOrder: 1 }).lean();
}

// GET /nodes/:id/tree: all descendants in one query (max depth 3 below a level-1 root)
export async function getSubtree(id: string) {
    const _id = toObjectId(id);
    const [result] = await WikiNodeModel.aggregate([
        { $match: { _id } },
        {
            $graphLookup: {
                from: "knowledge_nodes",
                startWith: "$_id",
                connectFromField: "_id",
                connectToField: "parentId",
                as: "descendants",
                maxDepth: MAX_LEVEL - 1,
            },
        },
    ]);
    if (!result) throw new HttpError(404, "Node not found");
    return buildTree(result, result.descendants);
}

type Flat = { _id: Types.ObjectId; parentId: Types.ObjectId | null; sortOrder: number;[k: string]: unknown };
function buildTree(root: Flat & { descendants?: unknown }, all: Flat[]) {
    const byParent = new Map<string, Flat[]>();
    for (const n of all) {
        const key = String(n.parentId);
        (byParent.get(key) ?? byParent.set(key, []).get(key)!).push(n);
    }
    const attach = (n: Flat): unknown => ({
        ...n,
        children: (byParent.get(String(n._id)) ?? [])
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map(attach),
    });
    const { descendants, ...rootNode } = root;
    return attach(rootNode as Flat);
}

// POST /nodes: level comes from the parent, so the client can't get it wrong
export async function createNode(input: CreateNodeBody) {
    let level = 1;
    let parentId: Types.ObjectId | null = null;

    if (input.parentId) {
        const parent = await getNodeById(input.parentId);
        if (parent.level >= MAX_LEVEL) throw new HttpError(400, `Max depth is ${MAX_LEVEL}`);
        level = parent.level + 1;
        parentId = parent._id;
    }

    const doc = await WikiNodeModel.create({ ...input, parentId, level });
    return doc.toObject();
}

// PUT /nodes/:id
export async function updateNode(id: string, input: UpdateNodeBody) {
    const node = await WikiNodeModel.findByIdAndUpdate(
        toObjectId(id),
        { $set: input },
        { new: true, runValidators: true }
    ).lean();
    if (!node) throw new HttpError(404, "Node not found");
    return node;
}

// DELETE /nodes/:id: refuse to orphan children
export async function deleteNode(id: string) {
    const _id = toObjectId(id);
    if (await WikiNodeModel.exists({ parentId: _id })) {
        throw new HttpError(409, "Node has children; delete or move them first");
    }
    const deleted = await WikiNodeModel.findByIdAndDelete(_id).lean();
    if (!deleted) throw new HttpError(404, "Node not found");
    return deleted;
}