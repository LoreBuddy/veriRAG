import { MongoClient } from "mongodb";

const client = await MongoClient.connect(process.env.MONGO_URL!);
export const db = client.db("veriWiki");