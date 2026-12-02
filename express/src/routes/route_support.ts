import { Router, type Request, type Response } from "express";
import * as svc from "@/services/service_support.ts";
import { validate } from "@/middleware/validate.ts";
import { IdParamsSchema, ListSupportTicketsQuerySchema, type ListSupportTicketsQuery } from "@/schemas/schema_support.ts";

export const supportRouter = Router();

supportRouter.get("/queue-summary", async (_req: Request, res: Response) => {
    res.json(await svc.getQueueSummary());
});

supportRouter.get(
    "/tickets",
    validate({ query: ListSupportTicketsQuerySchema }),
    async (_req: Request, res: Response) => {
        res.json(await svc.listTickets(res.locals.query as ListSupportTicketsQuery));
    }
);

supportRouter.get(
    "/tickets/:id",
    validate({ params: IdParamsSchema }),
    async (_req: Request, res: Response) => {
        res.json(await svc.requireTicket(res.locals.params.id));
    }
);
