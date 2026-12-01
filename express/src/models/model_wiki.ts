// src/models/knowledgeNode.model.ts
import { Schema, model, type InferSchemaType } from "mongoose";

const wikiSchema = new Schema(
    {
        parentId:  { type: Schema.Types.ObjectId, ref: "KnowledgeNode", default: null },
        level:     { type: Number, required: true, enum: [1, 2, 3, 4] },
        name:      { type: String, required: true, maxlength: 200, trim: true },
        icon:      { type: String, default: null, maxlength: 100 },
        content:   { type: String, default: null },
        tag:       { type: String, default: null, maxlength: 50 },
        sortOrder: { type: Number, required: true },
    },
    {
        collection: "knowledge_nodes", // your existing collection (not Mongoose's default "knowledgenodes")
        timestamps: true,              // manages createdAt / updatedAt
        versionKey: false,             // no __v field
        autoIndex: false,              // your migration owns the indexes
        autoCreate: false,             // your migration owns the collection and validator
    }
);

// Same rule as your $or validator: root = level 1, child = level > 1
wikiSchema.pre("validate", function () {
    const isRoot = this.parentId == null;
    if (isRoot && this.level !== 1) this.invalidate("level", "Root nodes must be level 1");
    if (!isRoot && this.level === 1) this.invalidate("level", "Child nodes must be level > 1");
});

export type WikiNode = InferSchemaType<typeof wikiSchema>;
export const WikiNodeModel = model("KnowledgeNode", wikiSchema);