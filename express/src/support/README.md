# Support MCP: JD comparison

This documents how the Support MCP prototype compares with the MCP-related
requirements in [`express/.doc/fabel.md`](../../.doc/fabel.md). It is a
prototype, not a complete production implementation of the role's requirements.

| JD requirement | Status in this implementation |
|---|---|
| Use the official TypeScript MCP SDK | **Implemented.** Uses `@modelcontextprotocol/server`. |
| Build MCP tools, resources, and prompts | **Implemented.** Tools: `search_tickets`, `get_ticket`, `update_ticket`, `update_ticket_status`; resources: `support://queue-summary` and `support://tickets/{id}`; prompt: `triage-ticket`. |
| Provide remote Streamable HTTP and local stdio transports | **Implemented.** HTTP MCP is loopback-only; stdio is available for a local process. HTTP protocol behavior was smoke-tested. Stdio shutdown on client EOF was tested, but a full Inspector/client session was not. |
| Connect tools to APIs/services and handle pagination, retries, idempotency, and rate limits | **Partial.** MCP tools call the Express Support REST API; the API uses the shared service and MongoDB, and ticket search is paginated. It is not connected to a Fable legacy API. Status-only updates are idempotent by value, but there is no general idempotency-key store; Express MCP actions have no retry or rate-limit handling. |
| Keep tool schemas stable as the server evolves | **Not implemented.** There is no explicit schema-versioning or compatibility policy. |
| Design a small, clear tool set with usable schemas and errors | **Implemented at a basic level.** Tools have descriptions and input schemas; lookup failures return explicit errors. |
| Evaluate how reliably models select and call tools | **Not implemented.** No model-based evaluation suite exists. |
| Test across MCP clients, including MCP Inspector | **Partial.** HTTP MCP primitives and authorization were smoke-tested. Setup instructions for Inspector are documented, but a full Inspector session and a range of MCP clients have not been tested. |
| Implement authentication and authorization, including OAuth 2.1 and user-scoped access | **Partial.** HTTP uses separate read/write bearer tokens and checks write scope. It does not use OAuth 2.1 or enforce per-customer access. Stdio is a local-process transport. |
| Treat tool content as untrusted and limit prompt-injection risk | **Basic guidance only.** The server tells the model not to treat ticket metadata as instructions or infer missing issue details. This is not a comprehensive prompt-injection defense. |
| Log tool calls safely and monitor latency, failures, and usage | **Not implemented.** There is no per-call audit logging or MCP usage/latency monitoring. |
| Tests, documentation, AWS/CI deployment, and accessibility | **Partial.** Backend tests, HTTP MCP smoke tests, and setup documentation exist. AWS deployment, CI/CD integration, and accessibility review of the Support UI are not included. |

`update_ticket` can change the local title, description, priority, or status.
Those edits do not change the source GitHub issue. The Support admin UI also
supports these edits through the protected REST API; enter the configured
Support API write token in the page to enable editing.

The server exposes MCP capabilities; it is not itself an MCP client. Use an
MCP-compatible host such as Inspector to connect. See the
[Support MCP setup guide](../../.doc/support-mcp.md) for connection details.

There is no pre-existing Fable ticket API in this repository. The new Support
REST API currently persists records in MongoDB, and MCP calls that API rather
than accessing MongoDB directly. Connecting a real legacy ticket API requires
its endpoint contract and authentication details.
