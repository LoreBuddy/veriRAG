import { Schema, model, type InferSchemaType } from "mongoose";

export const TICKET_STATUSES = ["open", "in_progress", "resolved"] as const;
export const TICKET_PRIORITIES = ["low", "medium", "high"] as const;
export const SOURCE_STATES = ["open", "closed"] as const;

const supportTicketSchema = new Schema(
    {
        id: { type: String, required: true, unique: true, immutable: true, maxlength: 100 },
        title: { type: String, required: true, maxlength: 300 },
        description: { type: String, required: true, maxlength: 300 },
        sourceRepository: { type: String, required: true, maxlength: 100 },
        sourceUrl: { type: String, required: true, unique: true, maxlength: 500 },
        sourceState: { type: String, required: true, enum: SOURCE_STATES },
        status: { type: String, required: true, enum: TICKET_STATUSES },
        priority: { type: String, enum: TICKET_PRIORITIES, default: null },
        labels: { type: [String], default: [] },
        sourceCreatedAt: { type: Date, required: true },
    },
    {
        collection: "support_tickets",
        timestamps: true,
        versionKey: false,
        autoIndex: false,
        autoCreate: false,
    }
);

supportTicketSchema.index({ sourceRepository: 1, sourceCreatedAt: -1 });
supportTicketSchema.index({ status: 1, sourceCreatedAt: -1 });
supportTicketSchema.index({ priority: 1, status: 1 });

export type SupportTicket = InferSchemaType<typeof supportTicketSchema>;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type SourceState = (typeof SOURCE_STATES)[number];

export const SupportTicketModel = model("SupportTicket", supportTicketSchema);
