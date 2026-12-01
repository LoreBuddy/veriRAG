import type { Db } from "mongodb";

export async function up(db: Db): Promise<void> {
  await db.createCollection("knowledge_nodes", {
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["level", "name", "sortOrder", "createdAt", "updatedAt"],
        properties: {
          parentId:  { bsonType: ["objectId", "null"] },
          level:     { bsonType: "number", enum: [1, 2, 3, 4] },
          name:      { bsonType: "string", maxLength: 200 },
          icon:      { bsonType: ["string", "null"], maxLength: 100 },
          content:   { bsonType: ["string", "null"] },
          tag:       { bsonType: ["string", "null"], maxLength: 50 },
          sortOrder: { bsonType: "number" },
          createdAt: { bsonType: "date" },
          updatedAt: { bsonType: "date" }
        }
      },
      $or: [
        { parentId: null, level: 1 },
        { parentId: { $ne: null }, level: { $gt: 1 } }
      ]
    }
  });

  const c = db.collection("knowledge_nodes");
  await c.createIndex({ parentId: 1, sortOrder: 1 });
  await c.createIndex({ level: 1 });
  await c.createIndex({ tag: 1 }, { sparse: true });
}

export async function down(db: Db): Promise<void> {
  await db.collection("knowledge_nodes").drop();
}