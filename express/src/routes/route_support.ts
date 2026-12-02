import { Router, type NextFunction, type Request, type Response } from "express";
import { matchesToken } from "@/support/token.ts";
import { HttpError } from "@/errors.ts";
import * as svc from "@/services/service_support.ts";
import { validate } from "@/middleware/validate.ts";
import {
    IdParamsSchema,
    ListSupportTicketsQuerySchema,
    UpdateSupportTicketBodySchema,
    type ListSupportTicketsQuery,
    type UpdateSupportTicketBody,
} from "@/schemas/schema_support.ts";

export const supportRouter = Router();

function requireWriteToken(req: Request, _res: Response, next: NextFunction) {
    const expectedToken = process.env.SUPPORT_API_WRITE_TOKEN;
    if (!expectedToken) {
        return next(new HttpError(503, "Support ticket editing is not configured."));
    }

    const authorization = req.get("authorization");
    const match = authorization ? /^Bearer\s+(.+)$/i.exec(authorization.trim()) : null;
    if (!match || !matchesToken(match[1], expectedToken)) {
        return next(new HttpError(401, "A valid Support write token is required."));
    }
    next();
}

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

supportRouter.patch(
    "/tickets/:id",
    requireWriteToken,
    validate({ params: IdParamsSchema, body: UpdateSupportTicketBodySchema }),
    async (_req: Request, res: Response) => {
        const { id } = res.locals.params as { id: string };
        const changes = res.locals.body as UpdateSupportTicketBody;
        const ticket = await svc.updateTicket(id, changes);
        if (!ticket) throw new HttpError(404, "Ticket not found");
        res.json(ticket);
    }
);

supportRouter.get(
    "/tickets/:id",
    validate({ params: IdParamsSchema }),
    async (_req: Request, res: Response) => {
        res.json(await svc.requireTicket(res.locals.params.id));
    }
);
