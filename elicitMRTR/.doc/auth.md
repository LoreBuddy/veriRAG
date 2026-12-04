MCP Client
|
| Authorization Code + PKCE
v
Auth0
|
| User login
v
Access Token
|
v
Hono MCP Server


Claude / ChatGPT / Cursor
|
| OAuth 2.1 + PKCE
v
Auth0
|
| JWT Access Token
v
LoreBuddy MCP (Hono)
|
| Validate JWT
| Check scopes
| Identify user + tenant
v
Backend APIs
|
| Tenant isolation
v
Customer Data

Ticket status updates require the caller's `tickets:write` scope. The MCP server
also sends its server-side `SUPPORT_API_WRITE_TOKEN` to the Express Support API;
never pass that token as a tool argument. Repeating a request to set the current
status returns the existing ticket without changing its `updatedAt` timestamp.
