import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from 'zod/v4';

const NWS_API = 'https://api.weather.gov';

interface AlertsResponse {
    features: {
        properties: { event?: string; headline: string; description: string };
    }[];
}

function createServer(): McpServer {

    const server = new McpServer({
        name: 'elicit-mrtr',
        description: 'A simple weather alert service',
        version: '0.0.1',
    });

    server.registerTool('getWeatherAlerts',
        {
            description: 'Get weather alerts for a given location',
            inputSchema: z.object({
                state: z.string().length(2).describe('Two-letter US state code, e.g. CA')
            })
        },
        async ({ state }) => {
            const code = state.toUpperCase();
            const url = `${NWS_API}/alerts/active?area=${code}`;
            const response = await fetch(url, { headers: { 'User-Agent': 'application/geo+json' } });
            if (!response.ok) {
                return { content: [{ type: 'text', text: `Error fetching weather alerts for ${code}: ${response.statusText}` }] };
            }
            const { features } = await response.json() as AlertsResponse;
            if (features.length === 0) { return { content: [{ type: 'text', text: `No weather alerts for ${code}` }] }; }

            const lines = features.map(f => f.properties.headline ?? f.properties.event ?? 'Unknown alert');
            return { content: [{ type: 'text', text: lines.join('\n') }] };
        }
    );

    return server;
}

void serveStdio(createServer);
console.error('weather MCP server running on stdio');