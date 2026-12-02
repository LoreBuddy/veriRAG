# Support and MCP testing

Support stores public, issue-backed tickets in MongoDB. The seed command imports
the latest 35 issues from `modelcontextprotocol/typescript-sdk` and 25 from
`modelcontextprotocol/inspector`, with source links and original labels. It does
not copy issue bodies. GitHub's source state initializes the local status;
status edits in Support never update GitHub.

Run these commands from `express` after configuring the existing MongoDB
environment:

```powershell
npm run migrate
npm run seed:support
npm run dev
```

The Support UI is available to administrators after the API and frontend are
running. It pages through ten tickets at a time; the seed provides at least six
pages. Read-only REST endpoints are `GET /support/tickets`,
`GET /support/tickets/:id`, and `GET /support/queue-summary`.

The MCP server exposes `search_tickets`, `get_ticket`, and
`update_ticket_status`, the `support://queue-summary` resource, the
`support://tickets/{id}` resource template, and the `triage-ticket` prompt.
Use `update_ticket_status` for status changes; write access over HTTP requires
the write token.

For local Inspector stdio testing, configure the Inspector command as
`npm run mcp:stdio` with `express` as its working directory. Stdio is a
local-process transport; status updates are available to that local client.

For HTTP MCP testing, set distinct `SUPPORT_MCP_READ_TOKEN` and
`SUPPORT_MCP_WRITE_TOKEN` environment variables, then run `npm run mcp:http`.
The HTTP server binds only to `127.0.0.1:8787`; use the read token for browsing
and the write token for status updates. Tokens are not supplied by the
application and must not be committed.
