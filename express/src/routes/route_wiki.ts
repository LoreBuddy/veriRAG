// src/routes/knowledgeNodes.routes.ts
import { Router, type Request, type Response } from "express";
import * as svc from "@/services/service_wiki.ts";
import { validate } from "@/middleware/validate.ts";
import {
    IdParamsSchema, ListNodesQuerySchema, CreateNodeBodySchema,
    type ListNodesQuery, type CreateNodeBody,
} from "@/schemas/schema_wiki.ts";

export const wikiRouter = Router();

wikiRouter.get("/", validate({ query: ListNodesQuerySchema }),
    async (_req: Request, res: Response) => {
        res.json(await svc.listNodes(res.locals.query as ListNodesQuery));
    });

wikiRouter.get("/:id", validate({ params: IdParamsSchema }),
    async (_req: Request, res: Response) => {
        res.json(await svc.getNodeById(res.locals.params.id));
    });

wikiRouter.get("/:id/children", validate({ params: IdParamsSchema }),
    async (_req: Request, res: Response) => {
        res.json(await svc.getChildren(res.locals.params.id));
    });

wikiRouter.get("/:id/tree", validate({ params: IdParamsSchema }),
    async (_req: Request, res: Response) => {
        res.json(await svc.getSubtree(res.locals.params.id));
    });

wikiRouter.post("/", validate({ body: CreateNodeBodySchema }),
    async (_req: Request, res: Response) => {
        res.status(201).json(await svc.createNode(res.locals.body as CreateNodeBody));
    });

wikiRouter.delete("/:id", validate({ params: IdParamsSchema }),
    async (_req: Request, res: Response) => {
        res.json({ deleted: await svc.deleteNode(res.locals.params.id) });
    });