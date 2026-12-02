// src/db/mongoose.ts
import mongoose from "mongoose";
import { env } from "../config/env.ts";

mongoose.set("strictQuery", true);

export async function connectDB(log: (message: string) => void = console.log): Promise<void> {
    mongoose.connection.on("connected", () => log("MongoDB connected"));
    mongoose.connection.on("error", (err) => console.error("MongoDB error:", err));
    mongoose.connection.on("disconnected", () => console.warn("MongoDB disconnected"));

    await mongoose.connect(env.mongoUri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        autoIndex: env.nodeEnv !== "production", // build indexes via migrations in prod
    });
}

export async function disconnectDB(): Promise<void> {
    await mongoose.connection.close();
}