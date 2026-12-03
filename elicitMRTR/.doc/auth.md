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
