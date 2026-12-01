// src/scripts/check-db.ts
import { fileURLToPath } from "node:url";
import path from "node:path";
import mongoose from "mongoose";

// .env is in the project root, two levels up from src/scripts/
const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env");
process.loadEnvFile(envPath);

const uri = process.env.MONGODB_URI; // ← use the exact name from your .env
console.log("env file:", envPath);
console.log("uri loaded:", uri ? "yes" : "NO");
if (!uri) process.exit(1);

const { WikiNodeModel } = await import("../models/model_wiki.ts");

await mongoose.connect(uri);
console.log("db:", mongoose.connection.name);
console.log("count:", await WikiNodeModel.countDocuments());
console.log("sample:", await WikiNodeModel.findOne().lean());
await mongoose.disconnect();