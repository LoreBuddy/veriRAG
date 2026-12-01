// src/middleware/validate.ts
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

type Schemas = { params?: ZodType; query?: ZodType; body?: ZodType };

export const validate = (schemas: Schemas) =>
    (req: Request, res: Response, next: NextFunction) => {
        res.locals.params = schemas.params ? schemas.params.parse(req.params) : req.params;
        res.locals.query  = schemas.query  ? schemas.query.parse(req.query)   : req.query;
        res.locals.body   = schemas.body   ? schemas.body.parse(req.body)     : req.body;
        next(); // a ZodError is thrown and caught by errorHandler
    };