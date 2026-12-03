// src/server.ts
import { McpServer, ResourceNotFoundError, ResourceTemplate } from "@modelcontextprotocol/server";
import { z } from "zod";
import * as supportService from "../support-service.js";

export function registerPrompt(server: McpServer) {
    server.registerPrompt(
        "triage-ticket",
        {
            description: "Instructions for triaging a specific support ticket.",
            argsSchema: z.object({
                id: z.string().describe("The ticket ID to triage")
            })
        },
        async ({ id }) => {
            return {
                messages: [
                    {
                        role: "user",
                        content: {
                            type: "text",
                            text: `Please review ticket ${id}. Assess its urgency, summarize the core issue, and propose a next action for the support team.`
                        }
                    }
                ]
            };
        }
    );
}