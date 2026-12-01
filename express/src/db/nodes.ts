import { type Db, ObjectId } from "mongodb";

export interface KnowledgeNode {
    _id: ObjectId;
    parentId: ObjectId | null;
    level: number;
    name: string;
    icon: string | null;
    content: string | null;
    tag: string | null;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
}

export type NewNode = {
    parentId?: string | null;
    name: string;
    icon?: string;
    content?: string;
    tag?: string;
    sortOrder?: number;
};

export type NodeUpdate = Partial<Pick<KnowledgeNode, "name" | "icon" | "content" | "tag" | "sortOrder">>;

const col = (db: Db) => db.collection<KnowledgeNode>("knowledge_nodes");

export async function createNode(db: Db, input: NewNode) {
    let level = 1;
    if (input.parentId) {
        const parent = await col(db).findOne({ _id: new ObjectId(input.parentId) });
        if (!parent) throw new Error("parent not found");
        if (parent.level >= 4) throw new Error("max depth is 4");
        level = parent.level + 1;
    }

    const now = new Date();
    const doc: Omit<KnowledgeNode, "_id"> = {
        parentId: input.parentId ? new ObjectId(input.parentId) : null,
        level,
        name: input.name,
        icon: input.icon ?? null,
        content: input.content ?? null,
        tag: input.tag ?? null,
        sortOrder: input.sortOrder ?? 0,
        createdAt: now,
        updatedAt: now
    };
    const { insertedId } = await col(db).insertOne(doc);
    return { _id: insertedId, ...doc };
}

export function updateNode(db: Db, id: string, fields: NodeUpdate) {
    return col(db).updateOne(
        { _id: new ObjectId(id) },
        { $set: { ...fields, updatedAt: new Date() } }
    );
}

// replaces ON DELETE CASCADE
export async function deleteNode(db: Db, id: string): Promise<number> {
    const [root] = await col(db)
        .aggregate<{ _id: ObjectId; d: { _id: ObjectId }[] }>([
            { $match: { _id: new ObjectId(id) } },
            {
                $graphLookup: {
                    from: "knowledge_nodes",
                    startWith: "$_id",
                    connectFromField: "_id",
                    connectToField: "parentId",
                    as: "d"
                }
            }
        ])
        .toArray();
    if (!root) return 0;
    const ids = [root._id, ...root.d.map((x) => x._id)];
    return (await col(db).deleteMany({ _id: { $in: ids } })).deletedCount;
}