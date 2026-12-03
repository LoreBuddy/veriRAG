import {Client} from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const client = new Client({name: 'elicit-mrtr-client', version:"1"});

const transport = new StdioClientTransport({
    command: 'npx',
    args: ['tsx', 'elicitMRTR/src/index.ts'],
});

await client.connect(transport);