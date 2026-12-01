// src/config/env.ts
const required = (key: string): string => {
    const v = process.env[key];
    if (!v) throw new Error(`Missing required env var: ${key}`);
    return v;
};

export const env = {
    port: Number(process.env.PORT ?? 3000),
    mongoUri: required("MONGODB_URI"),
    nodeEnv: process.env.NODE_ENV ?? "development",
};