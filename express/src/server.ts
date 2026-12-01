import express, { type Express, type Request, type Response } from "express";
import { db } from "./db/client.ts";
import { createNode, deleteNode } from "./db/nodes.ts";

const app: Express = express();
app.use(express.json());

app.get("/", (req: Request, res: Response) => {
  res.send("Hello, World!");
});

app.post("/nodes", async (req: Request, res: Response) => {
  try {
    res.status(201).json(await createNode(db, req.body));
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

app.delete("/nodes/:id", async (req: Request, res: Response) => {
  const deleted = await deleteNode(db, String(req.params.id));
  res.json({ deleted });
});

app.listen(3000, () => {
  console.log("Server is running on http://localhost:3000");
});