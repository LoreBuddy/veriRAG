import { MongoClient } from "mongodb";

// This manual smoke test lives outside migrations because migrate-mongo executes every TypeScript file in its migration directory.
const uri = "mongodb+srv://<username>:<password>@cluster0.mongodb.net/test?retryWrites=true&w=majority";

const client = new MongoClient(uri);

async function main() {
    try {
        await client.connect();

        console.log("MongoDB connected!");

        const db = client.db("admin");
        const result = await db.command({ ping: 1 });

        console.log("Ping:", result);
    } catch (error) {
        console.error("Connection failed:", error);
    } finally {
        await client.close();
    }
}

main();