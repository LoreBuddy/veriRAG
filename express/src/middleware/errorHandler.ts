// src/middleware/errorHandler.ts
import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { HttpError } from "../errors.ts";
// src/middleware/errorHandler.ts: add at the top of the function
import { ZodError } from "zod";


export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {

    if (err instanceof ZodError) {
        return res.status(400).json({
            error: "Validation failed",
            details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        });
    }
    if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message });
    }
    if (err instanceof mongoose.Error.ValidationError) {
        const details = Object.fromEntries(
            Object.entries(err.errors).map(([k, v]) => [k, v.message])
        );
        return res.status(400).json({ error: "Validation failed", details });
    }
    if (err instanceof mongoose.Error.CastError) {
        return res.status(400).json({ error: `Invalid ${err.path}` });
    }
    // Your migration's $jsonSchema rejected the write (code 121)
    if ((err as { code?: number }).code === 121) {
        return res.status(400).json({ error: "Document failed database validation" });
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
}