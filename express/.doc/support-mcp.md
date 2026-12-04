# Support and MCP testing

Support stores public, issue-backed tickets in MongoDB. The seed command imports
the latest 35 issues from `modelcontextprotocol/typescript-sdk` and 25 from
`modelcontextprotocol/inspector`, with source links and original labels. It does
not copy issue bodies. GitHub's source state initializes the local status;
local edits never update GitHub.

Run these commands from `express` after configuring the existing MongoDB
environment:

```powershell
npm run migrate
npm run seed:support
npm run dev
```

The Support UI is available to administrators after the API and frontend are
running. It pages through ten tickets at a time; the seed provides at least six
pages. REST endpoints are `GET /support/tickets`,
`GET /support/tickets/:id`, `GET /support/queue-summary`, and
`PATCH /support/tickets/:id`. The PATCH endpoint accepts local `title`,
`description`, `priority`, and/or `status` changes and requires a bearer token.
Status-only PATCH requests are idempotent by value: setting the current status
again returns the ticket without changing `updatedAt`. This is not a general
idempotency-key mechanism for arbitrary edits.
Set `SUPPORT_API_WRITE_TOKEN` for the Express API. The Support page asks for
this token when editing; it keeps it in memory for the current page only.
Use a long, random value and keep it out of source control. For local PowerShell
development, generate one with:

```powershell
[Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Set the generated value as `SUPPORT_API_WRITE_TOKEN` in `express/.env`; the API
and MCP processes both read it from there.

The MCP server exposes `search_tickets`, `get_ticket`, `update_ticket`, and
`update_ticket_status`, the `support://queue-summary` resource, the
`support://tickets/{id}` resource template, and the `triage-ticket` prompt.
Use `update_ticket` to edit the local title, description, priority, or status,
or `update_ticket_status` for status-only changes. Both operations affect only
the local Support record, not the source GitHub issue. Write access over HTTP
requires the write token.

MCP tools call the Express Support REST API; they do not access MongoDB
directly. Set `SUPPORT_API_BASE_URL` if the API is not at
`http://127.0.0.1:3000`. Set the same `SUPPORT_API_WRITE_TOKEN` for the API and
MCP process so MCP can forward authorized edits. This repository does not
contain a pre-existing Fable ticket API; connecting one requires its endpoint
contract and authentication details.

For local Inspector stdio testing, first keep the Express API running, then
configure the Inspector command as `npm run mcp:stdio` with `express` as its
working directory. Stdio is a local-process transport; ticket edits require
`SUPPORT_API_WRITE_TOKEN` in the MCP process environment.

For HTTP MCP testing, set distinct `SUPPORT_MCP_READ_TOKEN` and
`SUPPORT_MCP_WRITE_TOKEN` environment variables, then run `npm run mcp:http`.
The HTTP server binds only to `127.0.0.1:8787`; use the read token for browsing
and the write token for ticket edits. The MCP read/write tokens and the
`SUPPORT_API_WRITE_TOKEN` are separate credentials. Tokens are not supplied by
the application and must not be committed.
