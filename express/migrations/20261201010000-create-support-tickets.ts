import type { Db } from "mongodb";

export async function up(db: Db): Promise<void> {
    await db.createCollection("support_tickets", {
        validator: {
            $jsonSchema: {
                bsonType: "object",
                required: [
                    "id",
                    "title",
                    "description",
                    "sourceRepository",
                    "sourceUrl",
                    "sourceState",
                    "status",
                    "labels",
                    "sourceCreatedAt",
                    "createdAt",
                    "updatedAt",
                ],
                properties: {
                    id: { bsonType: "string", maxLength: 100 },
                    title: { bsonType: "string", maxLength: 300 },
                    description: { bsonType: "string", maxLength: 300 },
                    sourceRepository: { bsonType: "string", maxLength: 100 },
                    sourceUrl: { bsonType: "string", maxLength: 500 },
                    sourceState: { bsonType: "string", enum: ["open", "closed"] },
                    status: { bsonType: "string", enum: ["open", "in_progress", "resolved"] },
                    priority: {
                        bsonType: ["string", "null"],
                        enum: ["low", "medium", "high", null],
                    },
                    labels: { bsonType: "array", items: { bsonType: "string" } },
                    sourceCreatedAt: { bsonType: "date" },
                    createdAt: { bsonType: "date" },
                    updatedAt: { bsonType: "date" },
                },
            },
        },
    });

    const tickets = db.collection("support_tickets");
    await tickets.createIndex({ id: 1 }, { unique: true });
    await tickets.createIndex({ sourceUrl: 1 }, { unique: true });
    await tickets.createIndex({ sourceRepository: 1, sourceCreatedAt: -1 });
    await tickets.createIndex({ status: 1, sourceCreatedAt: -1 });
    await tickets.createIndex({ priority: 1, status: 1 });
}

export async function down(db: Db): Promise<void> {
    await db.collection("support_tickets").drop();
}
