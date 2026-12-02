import { z } from "zod";
import { connectDB, disconnectDB } from "../db/mongoose.ts";
import { SupportTicketModel, type TicketPriority } from "../models/model_support.ts";

const SOURCES = [
    { repository: "modelcontextprotocol/typescript-sdk", prefix: "sdk", count: 35 },
    { repository: "modelcontextprotocol/inspector", prefix: "inspector", count: 25 },
] as const;

const GitHubIssueSchema = z.object({
    number: z.number().int().positive(),
    title: z.string().min(1).max(300),
    html_url: z.string().url(),
    state: z.enum(["open", "closed"]),
    created_at: z.string().datetime(),
    labels: z.array(z.object({ name: z.string() })),
    pull_request: z.unknown().optional(),
});

function priorityFromLabels(labels: string[]): TicketPriority | null {
    for (const label of labels.map((value) => value.toLowerCase().replace(/[_-]+/g, " "))) {
        if (/^(p0|priority:?\s*(critical|urgent|high|p0|p1)|critical|urgent)$/.test(label)) return "high";
        if (/^(p2|priority:?\s*(medium|normal|p2)|medium)$/.test(label)) return "medium";
        if (/^(p3|priority:?\s*(low|p3)|low)$/.test(label)) return "low";
    }
    return null;
}

async function loadSourceIssues(repository: string) {
    const url = new URL(`https://api.github.com/repos/${repository}/issues`);
    url.search = new URLSearchParams({
        state: "all",
        per_page: "100",
        sort: "created",
        direction: "desc",
    }).toString();

    const response = await fetch(url, {
        headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": "veriRAG-support-seed",
        },
    });
    if (!response.ok) {
        throw new Error(`GitHub returned ${response.status} while loading ${repository}`);
    }

    const parsed = z.array(GitHubIssueSchema).parse(await response.json());
    return parsed.filter((issue) => issue.pull_request === undefined);
}

async function seed() {
    await connectDB();
    try {
        const operations = [];
        for (const source of SOURCES) {
            const issues = await loadSourceIssues(source.repository);
            if (issues.length < source.count) {
                throw new Error(
                    `Expected at least ${source.count} issues from ${source.repository}; received ${issues.length}`
                );
            }

            for (const issue of issues.slice(0, source.count)) {
                const labels = issue.labels.map(({ name }) => name);
                const sourceState = issue.state;
                operations.push({
                    updateOne: {
                        filter: { id: `${source.prefix}-${issue.number}` },
                        update: {
                            $setOnInsert: {
                                id: `${source.prefix}-${issue.number}`,
                                title: issue.title,
                                description: `Public issue from ${source.repository}. See the linked source for the original report.`,
                                sourceRepository: source.repository,
                                sourceUrl: issue.html_url,
                                sourceState,
                                status: sourceState === "open" ? "open" : "resolved",
                                priority: priorityFromLabels(labels),
                                labels,
                                sourceCreatedAt: new Date(issue.created_at),
                            },
                        },
                        upsert: true,
                    },
                });
            }
        }

        await SupportTicketModel.bulkWrite(operations, { ordered: false });
        const total = await SupportTicketModel.countDocuments();
        if (total < 60) {
            throw new Error(`Support needs 60 tickets for six pages; database contains ${total}`);
        }
        console.info(`Support seed complete: ${total} issue-backed tickets in MongoDB.`);
    } finally {
        await disconnectDB();
    }
}

seed().catch((error: unknown) => {
    console.error("Support seed failed:", error);
    process.exitCode = 1;
});
