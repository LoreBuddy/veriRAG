# veriRAG Project Overview

veriRAG is a Knowledge Base-first Agent platform designed for real-world operation and evaluation. It is built around persistent Threads, resumable Runs, versioned Events, immutable Document Versions, and explicit Provider failure semantics. It provides RAG, human-in-the-loop (HITL) workflows, RAG quality evaluation, and auditable Skill / Tool execution.

[![zread](https://img.shields.io/badge/Ask_Zread-_.svg?style=flat&color=00b0aa&labelColor=000000&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAxNiAxNiIgZmlsbD0ibm9uZSIgeG1zbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTQuOTYxNTYgMS42MDAxSDIuMjQxNTZDMS44ODgxIDEuNjAwMSAxLjYwMTU2IDEuODg2NjQgMS42MDE1NiAyLjI0MDFWNC45NjAxQzEuNjAxNTYgNS4zMTM1NiAxLjg4ODEgNS42MDAxIDIuMjQxNTYgNS42MDAxSDQuOTYxNTZDNS4zMTUwMiA1LjYwMDEgNS42MDE1NiA1LjMxMzU2IDUuNjAxNTYgNC45NjAxVjIuMjQwMUM1LjYwMTU2IDEuODg2NjQgNS4zMTUwMiAxLjYwMDEgNC45NjE1NiAxLjYwMDFaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik00Ljk2MTU2IDEwLjM5OTlIMi4yNDE1NkMxLjg4ODEgMTAuMzk5OSAxLjYwMTU2IDEwLjY4NjQgMS42MDE1NiAxMS4wMzk5VjEzLjc1OTlDMS42MDE1NiAxNC4xMTM0IDEuODg4MSAxNC4zOTk5IDIuMjQxNTYgMTQuMzk5OUg0Ljk2MTU2QzUuMzE1MDIgMTQuMzk5OSA1LjYwMTU2IDE0LjExMzQgNS42MDE1NiAxMy43NTk5VjExLjAzOTlDNS42MDE1NiAxMC42ODY0IDUuMzE1MDIgMTAuMzk5OSA0Ljk2MTU2IDEwLjM5OTlaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik0xMy43NTg0IDEuNjAwMUgxMS4wMzg0QzEwLjY4NSAxLjYwMDEgMTAuMzk4NCAxLjg4NjY0IDEwLjM5ODQgMi4yNDAxVjQuOTYwMUMxMC4zOTg0IDUuMzEzNTYgMTAuNjg1IDUuNjAwMSAxMS4wMzg0IDUuNjAwMUgxMy43NTg0QzE0LjExMTkgNS42MDAxIDE0LjM5ODQgNS4zMTM1NiAxNC4zOTg0IDQuOTYwMVYyLjI0MDFDMTQuMzk4NCAxLjg4NjY0IDE0LjExMTkgMS42MDAxIDEzLjc1ODQgMS42MDAxWiIgZmlsbD0iI2ZmZiIvPgo8cGF0aCBkPSJNNCAxMkwxMiA0TDQgMTJaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik00IDEyTDEyIDQiIHN0cm9rZT0iI2ZmZiIgc3Ryb2tlLXdpZHRoPSIxLjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K&logoColor=ffffff)](https://zread.ai/icey1287/veriRAG)

## Project Overview

veriRAG does not treat a chat request as a disposable HTTP call. It models user input, Agent execution, tool calls, retrieved evidence, human approvals, and final results as domain objects that can be persisted, replayed, and audited.

- **Conversation and execution**: A Thread defines a long-lived conversation boundary, Messages store the factual history, a Run represents one resumable execution, an Event Journal records execution, and Checkpoints let the same Run resume after an HITL pause.
- **Knowledge Base and retrieval**: Persistent Index Jobs build immutable Document Versions after upload. Leaf chunks are stored in Milvus, while parent chunks and version metadata are stored in PostgreSQL. A two-phase publication switches to a new version without contaminating the currently searchable version during construction.
- **RAG pipeline**: Dense and Milvus-native BM25 retrieval feed RRF, Auto-merging, optional Reranking, evidence grading, and at most one Step-back / HyDE rewrite before answer generation. Observable details are retained in `rag_trace`.
- **Capability system**: A version-pinned Skill / Tool Registry manages the Knowledge Base, weather, read-only SQL, Web Research, Sandbox, and restricted HTTPS JSON Tools. Tool schemas are disclosed only as authorized for the current Run.
- **Model control plane**: Administrators maintain Model Profiles without Secrets and assign models to the Answer, Fast, Grader, and Evaluator roles. Runs and Evaluation Jobs freeze a Model Snapshot at creation.
- **Evaluation**: Supports versioned repository Datasets, Observations, baselines, and CI Gates, as well as persistent Dataset / Job / Case APIs, a dedicated Evaluation Worker, and a frontend evaluation workbench.
- **Authentication and isolation**: Browser Access Tokens remain in memory, while opaque Refresh Tokens rotate through HttpOnly Cookies. RBAC, ingress rate limits, Guardrails, read-only SQL boundaries, and an isolated Sandbox constrain high-risk capabilities.
- **Frontend and backend**: The backend uses FastAPI, SQLAlchemy, PostgreSQL, Redis, and Milvus. The frontend uses Vite, Vue 3, TypeScript, Pinia, and Axios; production assets are served by FastAPI on the same origin.

The system keeps only the canonical Thread / Run / Event Interface. The legacy `/chat`, `/chat/stream`, and `/sessions` compatibility endpoints have been removed; there is no second execution path maintained through dual writes, dual reads, or hidden fallbacks.

## Key Architecture Capabilities

- **Resumable Run/Event stream**: Events are written to the PostgreSQL Journal before being projected through SSE. The frontend deduplicates by sequence, reconnects with `Last-Event-ID`, and replays through `/events`. `message.completed` and terminal Events are authoritative; Redis is used only for low-latency notifications.
- **HITL and real cancellation on the same Run**: Checkpoint, Run, Thread, and assistant Message identities remain stable across pauses and resumes. Stop requests cancellation of the backend Run; closing a browser or SSE connection stops observation only and does not claim execution has ended.
- **Two-phase Document Version publication**: An Index Job builds in an isolated candidate scope and verifies the exact manifest, then atomically switches the current version using PostgreSQL CAS. A failed build does not affect the published version.
- **Hybrid retrieval and reranking**: Dense vectors and Milvus-native BM25 sparse vectors are fused with RRF. Auto-merging runs on the full candidate pool before bounded reranking with input budgets, timeouts, and circuit-breaker protection.
- **Strict retrieval fallback semantics**: Dense fallback is used for an affected target only when the Milvus Adapter explicitly reports sparse or Hybrid capability incompatibility, reusing the same query embedding. Connection failures, timeouts, unavailable services, invalid parameters, and malformed responses fail explicitly instead of appearing to succeed through fallback.
- **Bounded reranking fallback**: If reranking is not configured, the fused candidate order is retained. If a configured Rerank Provider still fails after its limited retries, the system falls back to the RRF / Auto-merging result and records the error code, attempt count, and `rerank_fallback_applied` in the RAG Trace. It does not invoke another retrieval implementation.
- **Low-latency complexity planning**: Local rules send obvious short, single-fact questions directly to retrieval. The Fast model classifies other questions in one call. Complex questions produce 2–4 sub-questions that run retrieval and evidence grading in parallel through LangGraph `Send`, then are deduplicated and synthesized.
- **Corrective RAG with a single rewrite choice**: The Grader makes one structured judgment about relevance, answerability, ambiguity, and route. If evidence is insufficient, the Fast model chooses either Step-back or HyDE and performs only one rewritten retrieval and one re-evaluation.
- **Agent loop and budget protections**: A fixed middleware chain constrains model calls, Tool calls, recursion, deadlines, context budgets, and repeated Tool fingerprints. Excessive repeats or A/B alternating loops return `TOOL_LOOP_BLOCKED`.
- **Persistent model control plane**: Answer, Fast, Grader, and Evaluator assignments are stored in the database. Each Run and Evaluation Job freezes its complete Model Snapshot, so later control-plane changes do not alter active or HITL-waiting work.
- **Automated RAG evaluation**: A persistent Evaluation Worker performs retrieval and answer generation for each Case, evaluating correctness, groundedness, relevance, completeness, unsupported claims, and conflict disclosure. Reports can be compared with baselines and quality Gates.
- **Browser authentication lifecycle**: Access Tokens are not written to `localStorage`. Refresh Tokens are carried only by an HttpOnly Cookie with a fixed `Path=/auth` and are rotated on every use. Replay of a revoked token still within its natural validity period revokes all active refresh credentials for that user.
- **Ingress protection and browser response headers**: Production uses shared Redis rate limits and HMACs identities before they enter a bucket. Login and registration apply IP and IP-plus-username limits before password hash verification. CSP protects only the production frontend HTML; other security headers apply globally.
- **Read-only SQL Assistant**: Available only to `admin`, it is constrained by a dedicated database account, schema/table allowlists, AST validation, permissions, RLS, cost and timeout limits, result-size limits, and sensitive-field redaction. DDL and DML are not supported.
- **Targeted Web Research**: `web_search` assigns Source IDs such as `S1` and `S2` for the current Run. `web_fetch(source_id, query?)` uses Tavily Extract to return up to three query-ranked chunks instead of fetching or injecting an entire webpage.
- **Auditable Tool execution**: The Registry determines which capabilities are visible, Guardrails enforce deterministic constraints before handlers run, and the Sandbox isolates only approved code execution. Ordinary `ALLOW` decisions are not shown in the frontend; users see only denials or approval requirements, while detailed policy reasons go only to redacted ToolAudit records.

## Frontend Capability Center and Specialist Modes

After signing in, users can choose the Skill for the current Thread through these entry points:

- **Capability Center** in the sidebar or welcome page: browse Skills and Tools visible to the current account, filter by availability, and view role requirements, network policy, resource scope, Tool exposure method, and whether approval is required before creating a Run.
- **Mode selector** in the composer: switch between Smart Chat, Knowledge Base Q&A, and specialist Skills, with the current mode’s constraints and quick prompts shown.
- **Command palette** with `⌘K` (`Ctrl+K` on Windows/Linux): search modes or Skills, navigate with the arrow keys, press `Enter` to select, and `Esc` to close. Unavailable capabilities are marked as unauthorized or unconfigured and do not create a Run.

Productized entry points include:

- **Knowledge Base**: Administrators can upload, search, and delete documents on the Knowledge Base page and monitor persistent indexing and cleanup progress. Conversations use the currently published Document Version for RAG Q&A and show retrieval, grading, rewriting, merging, and citation details.
- **Web Research**: Investigate public questions with time-range or source preferences. It is available only when the feature flag, Tavily Keyless Runtime, role, and restricted public-network policy all allow it. External facts are cited with Source IDs from the current Run.
- **SQL Assistant**: Describe metrics, dimensions, filters, and time ranges in natural language. It queries only the allowlisted PostgreSQL catalog and does not support writes.
- **Sandbox**: Submit source code using Python or Shell. The mode has no network, host mounts, or persistent workspace. Confirmation before submission issues a names-only grant for the single Run about to be created.

The administrator sidebar provides three full-page control planes:

- **LLM Models**: Manage Model Profiles, inspect Stream / Structured Output capabilities, and assign Answer, Fast, Grader, and Evaluator roles. API Keys remain on the server; the frontend shows only whether each is configured.
- **Skill / Tool**: Configure SQL Assistant, Tavily Keyless, built-in and custom Skills, and restricted HTTPS JSON Tools. Secret values remain in the server environment.
- **Evaluation**: Import versioned Datasets, select a baseline, start persistent Evaluation Jobs, and inspect historical trends, Gates, Cases, Judge reasons, and Evidence identities.

Approval happens before Run creation. There is currently no approval state machine that pauses a started Run for temporary privilege escalation and then resumes it. An approval-only Tool that was not pre-authorized in the creation request is rejected.

### Artifact Display and Download Boundaries

The frontend projects `artifact.created` Events into the timeline and Artifact cards, but descriptors are separate from download capabilities:

- `artifact://art_*` represents a stable Artifact identity only; it cannot be converted directly into a host path or object-storage key.
- The frontend previews or downloads through a same-origin request with the current Access Token only after the server has persisted the Artifact, verified ownership, and published an `/api/artifacts/art_*` URI.
- The current Sandbox does not export persistent Artifacts. Temporary workspaces are destroyed after the call, and files do not expose container or host paths.

## Runtime Topology and Responsibility Boundaries

The local unified launcher and production supervisor both manage three long-running processes:

| Process | Production entry point | Primary responsibilities |
| --- | --- | --- |
| API | `uvicorn backend.app:app` | HTTP, SSE, authentication, Thread/Run scheduling, control planes, and production static assets |
| Index worker | `python -m backend.workers.indexing` | Document Version construction and publication, retries, cleanup, and heartbeat |
| Evaluation worker | `python -m backend.workers.evaluation` | Claiming Evaluation Jobs, executing Cases, judging, reporting, and heartbeat |

An upload returning `202` means only that the task entered the persistent queue; it does not mean indexing has started. If the Knowledge Base shows a queued task, check the `indexing_worker` status in `/health/ready` and start `uv run --no-sync python -m backend.workers.indexing` separately from the repository root.

Storage responsibilities are kept distinct:

| Resource | Authoritative responsibility | Responsibilities it does not have |
| --- | --- | --- |
| PostgreSQL | User, Refresh ledger, Thread, Message, Run, Event, Checkpoint, Document Version, Job, model and capability control planes | Vector nearest-neighbor retrieval |
| Redis | Low-latency Event notifications, version-bound parent-chunk cache, distributed rate limits | Thread history or final Run state |
| Milvus | Dense / BM25 retrieval data for the currently active Document Version | Version publication decisions or business transaction facts |
| `UPLOAD_DIR` | Persistent document source objects readable by the indexing worker | Public static file downloads |
| `frontend/dist` | Production frontend build output | Replacing the Vite development server |

The API and both workers must use the same release and configuration. The API and indexing worker must also share a persistent `UPLOAD_DIR`. PostgreSQL is the source of truth for claiming and recovering tasks, so process restarts must not lose committed work.

## Local Setup

### Requirements

- Python 3.12+
- [uv](https://docs.astral.sh/uv/)
- Node.js 20.19+ and npm 10+
- Docker and Docker Compose

### 1. Configure the environment

```bash
cp .env.example backend/.env
```

By default, the backend reads configuration from `backend/.env`. Relative paths for `UPLOAD_DIR` and `SKILL_DIR` are resolved from `backend/`. Set the Skill directory to `./skills/catalog`.

At minimum, update these settings:

- `ARK_API_KEY`, `BASE_URL`, `MODEL`, `FAST_MODEL`, `GRADE_MODEL`, and `EVALUATION_MODEL`; these model values are used only to seed initial defaults for the model control plane.
- `JWT_SECRET_KEY`: a random value of at least 32 characters, for example one generated with `openssl rand -hex 32`.
- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`: obtain these from the Supabase project API settings. Set the corresponding `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `frontend_veriRAG/.env.development` and `frontend_veriRAG/.env.production`. `VITE_CORE_API` specifies the FastAPI API origin; leave it empty to use the frontend origin. Vite loads the appropriate development or production mode automatically. Do not put a Supabase secret key in the frontend.

When the frontend and backend use different origins, `CORS_ORIGINS` on the backend must include the exact frontend origin and `CORS_ALLOW_CREDENTIALS=true` must be enabled. Cross-site deployments also require `AUTH_REFRESH_COOKIE_SECURE=true` and `AUTH_REFRESH_COOKIE_SAMESITE=none`. Browsers may restrict cross-site Cookies, so same-origin deployment or a same-site API proxy is preferred for production.

Supabase Auth handles email/password registration and login. If email verification is enabled, users must verify their email first. New accounts default to regular users; administrator roles can be granted only through controlled backend operations. The application stores the Supabase user UUID in `users.zid`; `users.id` remains the internal primary key for existing relational tables.

The PostgreSQL and Redis DSNs in `.env.example` match the development Compose defaults. Reranking, Web Research, SQL Assistant, and Sandbox are optional capabilities that are disabled by default or support explicit fallback behavior.

### 2. Start dependencies and install the project

```bash
docker compose up -d
docker compose ps

uv sync --frozen

cd frontend
npm ci
npm run build
cd ..

uv run --frozen alembic upgrade head
uv run --frozen python -m backend.tools.registry_cli validate
```

The development Compose file starts PostgreSQL, Redis, etcd, MinIO, Milvus, and Attu only; it does not start application processes.

### 3. Start the application

```bash
./scripts/start.sh
```

The unified launcher manages three processes:

- FastAPI API
- Persistent indexing worker
- Evaluation worker

If any process exits unexpectedly, the launcher shuts down the others to avoid a state where the API is available but no background worker is consuming jobs. To disable Uvicorn auto-reload, run:

```bash
./scripts/start.sh --no-reload
```

After startup, visit:

- Application: <http://127.0.0.1:8000/>
- API docs: <http://127.0.0.1:8000/docs>
- Readiness: <http://127.0.0.1:8000/health/ready>
- Attu: <http://127.0.0.1:8080/>

For frontend development, open another terminal and run `cd frontend && npm run dev`. Vite listens on port 3000 and proxies API requests to port 8000.

## Production Deployment

Production Compose also manages only PostgreSQL, Redis, etcd, MinIO, Milvus, and Attu. The API, indexing worker, and Evaluation worker must be managed separately by systemd, Kubernetes, or an equivalent supervisor, using the same code release and environment configuration. The API and indexing worker must share a persistent `UPLOAD_DIR`.

See the [Production Deployment Runbook](docs/runbooks/deployment.md) for Secrets, migrations, builds, startup of the three processes, health checks, release order, and cleanup jobs. Do not use `python backend/app.py`; the production API entry point is `uvicorn backend.app:app`.

### Production release checklist

- Set `APP_ENV=production`; do not use example defaults for production databases, Redis, MinIO, or model Secrets.
- Use two different random values of at least 32 characters for `JWT_SECRET_KEY` and `RATE_LIMIT_HMAC_KEY`.
- Enable `AUTH_REFRESH_COOKIE_SECURE=true`, `RATE_LIMIT_BACKEND=redis`, and `INDEX_WORKER_REQUIRED=true`.
- Back up PostgreSQL before release, then run Alembic migrations, schema-current validation, Registry validation, and the frontend build.
- Start the indexing and Evaluation workers before the API. Restore traffic only after checking live and ready health, login, Thread/Run, Knowledge Base Q&A, and a minimal Evaluation Job.
- Refresh ledger cleanup is not run on the API hot path. A scheduler must periodically run `python -m backend.auth.cleanup`.

## Capability Configuration and Security Boundaries

### Skill / Tool Registry

Validate the Registry before startup or release:

```bash
uv run --frozen python -m backend.tools.registry_cli validate
uv run --frozen python -m backend.tools.registry_cli list-skills --role user
uv run --frozen python -m backend.tools.registry_cli list-tools --role user
```

Skill content is disclosed to the Agent only after an explicit slash command, trusted routing, or `describe_skill`; `tool_search` returns only deferred schemas authorized for the current Run. Administrators can edit or disable built-in Skills, create custom Skills and declarative public HTTPS JSON Tools, and configure SQL Assistant and Web Research in the **Skill / Tool** control plane.

Custom HTTP Tools support only fixed HTTPS endpoints, GET/POST, JSON Schema, static Headers, and references to environment Secret Headers. Arbitrary server-side Python, Shell, or plugin code is not accepted. See the [Skill / Tool Registry Runbook](docs/runbooks/skill-tool-registry.md) for directory layout, manifests, hash pinning, rollback, and Secret rules.

### Model control plane

LLM Models separates model configuration from runtime Secrets:

- `ARK_API_KEY` and Provider endpoint Secrets remain in the server environment.
- `MODEL`, `FAST_MODEL`, `GRADE_MODEL`, `EVALUATION_MODEL`, and `BASE_URL` are used only to seed the database when it has not yet been initialized.
- Administrators manage Model Profiles through `/v1/models` and assign models to Answer, Fast, Grader, and Evaluator roles.
- New Runs and Evaluation Jobs freeze Profile, Assignment, and capability information at creation. Control-plane changes do not affect tasks already running or waiting for HITL.
- Remove active Assignments and other references before deleting or disabling a Profile.

### SQL Assistant

SQL Assistant is disabled by default. When enabled, it requires a PostgreSQL read-only account whose username differs from the application’s write account, explicit schema/table allowlists, RLS, and the `admin` role:

```dotenv
SQL_ASSISTANT_ENABLED=true
SQL_ASSISTANT_DSN=postgresql://veriRAG_sql_reader:<secret>@db/analytics?sslmode=require
SQL_ASSISTANT_EXPECTED_ROLE=veriRAG_sql_reader
SQL_ASSISTANT_ALLOWED_SCHEMAS=analytics
SQL_ASSISTANT_ALLOWED_TABLES=analytics.orders,analytics.customers
SQL_ASSISTANT_SENSITIVE_COLUMNS=analytics.customers.email
```

`sql_schema` and `sql_query` are disclosed on demand as deferred Tools. Runtime accepts only a single bounded, read-only query and checks the AST, object allowlist, actual database permissions, RLS, estimated cost, statement timeout, lock timeout, row count, byte count, cell size, and sensitive-field redaction. See the [SQL Assistant Runbook](docs/runbooks/sql-assistant.md) for configuration, validation, rotation, and emergency disablement.

### Web Research

Web Research is disabled by default and can be enabled by an administrator in the control plane:

```dotenv
WEB_RESEARCH_ENABLED=true
WEB_RESEARCH_SEARCH_PROVIDER_MAX_RESULTS=3
WEB_RESEARCH_SEARCH_MODEL_VISIBLE_RESULTS=3
WEB_RESEARCH_SEARCH_PER_SOURCE_MAX_BYTES=480
WEB_RESEARCH_SEARCH_TOTAL_SNIPPET_MAX_BYTES=1440
WEB_RESEARCH_FETCH_CHUNKS_PER_SOURCE=3
WEB_RESEARCH_FETCH_RESPONSE_MAX_BYTES=6144
WEB_RESEARCH_FETCH_RUN_TOTAL_MAX_BYTES=12288
```

`web_search` and `web_fetch` are disclosed only when the feature flag, Tavily Keyless Runtime, active Skill, role, and `restricted` network policy all permit them. The model-facing projection from `web_search` contains only the Run-local `source_id`, `title`, source domain, and a short `snippet`; the full URL and server-side Evidence remain on the backend. `web_fetch` accepts only a Source ID from the same Run and an optional query.

Search and Fetch have separate model-visible budgets; Search does not consume the Run-wide Fetch allowance. Runtime connects only to the fixed Tavily `/search` and `/extract` endpoints. Extract always uses `chunks_per_source=3` and `extract_depth=basic`; each chunk is limited to about 500 characters before entering model context. The model cites sources inline using `[S1]`, and the server renders known Source IDs as links in the terminal response. See the [Web Research Runbook](docs/runbooks/web-research.md) for launch, budgets, and incident response.

### Guardrails and Sandbox

Every Registry-bound Tool passes deterministic Guardrails before its handler. The internal decisions `ALLOW`, `DENY`, and `REQUIRE_APPROVAL` constrain the actual Tool handler; they do not make additional model calls:

- A normal `ALLOW` proceeds without showing a “policy allowed” notice in the frontend.
- Only `DENY` produces a user-visible policy rejection.
- `REQUIRE_APPROVAL` accepts only pre-authorization supplied when creating the current Run; temporary privilege escalation during a Run is not supported.
- Policy version/hash, detailed reasons, and redacted call parameters go into ToolAudit, not public Events or SSE.
- High-risk groups such as `shell`, `code`, `process`, `network-private`, and `high-risk` remain hard-denied unless handled by an isolated Runtime.

Sandbox is disabled by default. When enabled, it uses a local digest-pinned image, fixed non-root runner, read-only root filesystem, no network, no bind mounts, and a size-limited tmpfs workspace:

```dotenv
SANDBOX_ENABLED=true
SANDBOX_ADAPTER=docker
SANDBOX_DOCKER_IMAGE=sha256:<local-image-sha256>
SANDBOX_DOCKER_HOST=unix:///path/to/veriRAG-rootless.sock
SANDBOX_REQUIRE_ROOTLESS=true
```

Only a trusted admin can confirm before Run creation and submit `approved_tools=["sandbox_execute"]`. The grant is bound to the user, Tenant, Thread, Run, and Tool name, and cannot be reused across Runs. If Sandbox is enabled but its daemon or image is not ready, `/health/ready` returns 503; Docker is not probed when Sandbox is disabled. See the [Guardrails and Sandbox Runbook](docs/runbooks/guardrails-and-sandbox.md) for release, smoke testing, and auditing.

### Browser authentication and ingress rate limits

Browser authentication uses short-lived Access Tokens and rotatable Refresh Tokens:

- Access Tokens remain in the current page’s JavaScript memory. Protected APIs use the standard `Authorization: Bearer <access-token>` header.
- On page refresh, the session is restored through credentialed `/auth/refresh`; credentials are not read from `localStorage`.
- Opaque Refresh Tokens are transmitted only through an HttpOnly Cookie with `Path=/auth`; the server stores only a SHA-256 hash.
- Every refresh rotates the token. Replay of a revoked token that is still within its natural validity period revokes all active refresh credentials for that user.
- `/auth/logout` revokes the current device; `/auth/logout-all` revokes all devices.

A shared promise coalesces refreshes within a tab. Browsers supporting Web Locks also serialize rotation across tabs. After acquiring the lock, the client rechecks the generation, revocation tombstone, and username identity. Axios retries a 401 only once and only when it still belongs to the same Access Token and username, preventing requests from an old account from reusing credentials for a new account.

The server’s refresh write path locks `User → RefreshToken` to reduce the risk of active tokens remaining after concurrent rotation and logout-all operations. After natural expiration, ledger entries are retained for `AUTH_REFRESH_LEDGER_RETENTION_DAYS` for auditing and diagnosis, then removed by a separate task:

```bash
uv run --no-sync python -m backend.auth.cleanup
```

Supabase Auth manages email addresses and passwords. After validating a Supabase access token, the backend looks up or creates a local user using the Supabase UUID in `users.zid`. The Supabase access token is not used to access business APIs; the application continues to issue short-lived Access Tokens held only in browser memory and rotates Refresh Tokens through an HttpOnly Cookie.

Production authentication requires at least:

```dotenv
APP_ENV=production
AUTH_REFRESH_COOKIE_SECURE=true
AUTH_REFRESH_COOKIE_SAMESITE=lax
AUTH_REFRESH_LEDGER_RETENTION_DAYS=30
RATE_LIMIT_ENABLED=true
RATE_LIMIT_BACKEND=redis
RATE_LIMIT_HMAC_KEY=<random-secret-at-least-32-characters-and-different-from-JWT_SECRET_KEY>
RATE_LIMIT_KEY_PREFIX=veriRAG
```

Supabase identity exchange, Thread Run, HITL resume, uploads, and general APIs use separate rate-limit policies. Rate Limiting reads only the ASGI `scope.client` value corrected by a trusted proxy; it does not trust arbitrary `X-Forwarded-For` headers.

All unsafe `/auth` POST requests first validate Origin / Fetch Metadata, JSON media type, Content-Length, and a 16 KiB body limit. `Referrer-Policy`, `nosniff`, `X-Frame-Options: DENY`, and `Permissions-Policy` apply to all HTTP responses. CSP applies only to production frontend HTML, leaving FastAPI `/docs` and `/redoc` unaffected. See the [Authentication and Refresh Ledger Runbook](docs/runbooks/auth-token-lifecycle.md) for the full lifecycle and cleanup steps.

## Directory Layout and Architecture

![veriRAG system architecture](docs/architecture/assets/veriRAG-system-architecture.png)

[View the interactive architecture diagram](docs/architecture/veriRAG-system-architecture.html) ·
[View the editable Archify source](docs/architecture/veriRAG-system-architecture.archify.json)

### Backend

Backend code is in `backend/`; imports consistently use `from app.xxx import ...`:

- [backend/app.py](backend/app.py): FastAPI entry point, lifecycle, CORS, security headers, routes, and production static asset mounting.
- `api/`: HTTP layer.
  - [backend/api/router.py](backend/api/router.py): Aggregates health, auth, capabilities, models, evaluations, threads, documents, and runs routes.
  - `api/routes/`: Request validation, authentication, response schemas, and service calls for each domain.
  - [backend/api/resources.py](backend/api/resources.py): Shared resources such as Milvus and the upload directory.
- `threads/`: Thread lifecycle, ID constraints, Message pagination, append versions, and active Run projections.
- `runs/`: Run creation and idempotency, Thread concurrency control, owner leases/fencing, cancellation, HITL resume, and Agent scheduling.
- `events/`: Event v1 contract, PostgreSQL Journal/outbox, Redis notifications, and resumable SSE Adapter.
- `agent/`: `AgentRuntimeFactory`, fixed middleware chain, Run-local Context, budgets, and Tool loop detection.
- `rag/`: Complexity planning, retrieval, evidence grading, Step-back / HyDE, synthesis, reranking, and RAG Trace.
- `indexing/`: Document parsing, three-level chunking, Embeddings, Milvus schema/read/write, and ParentChunk Store.
- `documents/`: Document Catalog, two-phase Document Version publication, Index Jobs, retirement, and cleanup.
- `evaluation/`: Dataset / Observation / Gate contracts, offline scoring, Live/Prediction Adapters, persistent Jobs/Cases, Judge Runtime, and report building.
- `model_control/`: Model Profiles, Assignments, Model Snapshots, and compatibility checks.
- `capabilities/`, `skills/`, and `tools/`: Capability catalog, persistent control plane, Skill loading, and Tool Adapters.
- `guardrails/`: Deterministic policy and Run-bound approval before Tool calls.
- `sandbox/`: Isolated execution contract, budgets, disabled Adapter, and Docker Adapter.
- `sql_assistant/`: Read-only PostgreSQL catalog, AST policy, query budgets, result encoding, and redaction.
- `web_research/`: Tavily Search/Extract, Run-local Source IDs, and short citation rendering.
- `providers/`: Model, Embedding, and Rerank Provider Adapters, error classification, retries, and lifecycle.
- `auth/`: Access/Refresh issuance, opaque hashes, rotation, replay detection, revocation, and ledger cleanup.
- `rate_limits/`: Ingress policies, HMAC identity, fixed-window limiter, and memory/Redis Adapters.
- `security/`: Origin validation, production frontend CSP, global security headers, and safe Milvus filter construction.
- `infra/`: Infrastructure Adapters for databases, Redis, and authentication dependencies.
- `db/`: SQLAlchemy ORM and persistence models corresponding to Alembic.
- `schemas/`: HTTP request and response Pydantic schemas.
- `workers/`: Standalone process entry points.
  - [backend/workers/indexing.py](backend/workers/indexing.py): Persistent Index Job worker.
  - [backend/workers/evaluation.py](backend/workers/evaluation.py): Persistent RAG Evaluation worker.

### Frontend

The frontend is in `frontend/` and uses Vite + Vue 3 + TypeScript + Pinia + Axios + Sass:

- `src/auth/session.ts` and `stores/auth.ts`: In-memory Access Token, page restoration, single-flight refresh, cross-tab coordination with Web Locks, one-time 401 retry, and logout revocation.
- `stores/threads.ts`: Thread creation, listing, switching, and authoritative deletion.
- `stores/runs.ts`: Durable Runs, Event cursors, replay, HITL resume, and real cancellation.
- `stores/chat.ts`: Projects Events for a matching `thread_id/run_id` onto the corresponding assistant Message and RAG steps.
- `stores/documents.ts`: Persistent progress for Documents, build Jobs, and cleanup Jobs.
- `stores/models.ts`, `stores/capabilityAdmin.ts`, and `stores/evaluations.ts`: State for the three administrator control planes.
- `events/runEventStream.ts`: Parses Event v1 SSE, resumes with `Last-Event-ID`, and advances the cursor only after a successful reducer update.
- `events/runEventReducer.ts`: Validates by schema version, Run, and sequence; deduplicates and projects Events.
- `components/Chat/ThinkingTrace.vue` and `RetrievalTraceDetails.vue`: Show public retrieval, grading, rewriting, and merging steps without private model reasoning.
- `components/Chat/References.vue`: Shows Knowledge Base sources, RRF / Rerank scores, hierarchy, merged leaf chunks, and page numbers.
- `components/Documents/UploadSection.vue` and `DocumentSettings.vue`: Upload, publication, and cleanup state machines.
- `components/Models/ModelCenter.vue`: Model control plane.
- `components/Capabilities/CapabilityCenter.vue` and `CapabilityAdmin.vue`: Capability catalog and configuration.
- `components/Evaluations/RagEvaluationWorkbench.vue`: Dataset, Job, Case, trends, and Gate workbench.
- `components/Run/ExecutionTimeline.vue`: Tool, Guardrail, Artifact, and terminal states; normal `ALLOW` is not shown as an extra execution warning.

Development build commands:

```bash
cd frontend
npm run dev
npm run build
```

`npm run dev` listens on <http://localhost:3000> by default and proxies API requests. `npm run build` outputs `frontend/dist/`, served statically by FastAPI in production mode.

### Data, migrations, and evaluation assets

- `alembic/`: Forward migrations for the PostgreSQL schema.
- `data/documents/`: Default local upload directory; in production, point `UPLOAD_DIR` at a persistent volume.
- `evals/rag/`: Versioned Datasets, controlled corpus, Observations, baselines, Gates, and JSON Schemas.
- `scripts/evaluate_rag.py`: Offline validation, scoring, and report command.
- `docs/adr/`: Architecture Decision Records; `docs/runbooks/`: deployment and operations procedures.
- `tests/`: Backend unit, contract, integration, fault-injection, performance guard, and migration tests.
- `frontend/e2e/` and frontend `*.spec.ts`: Browser E2E and component/state unit tests.

## Core Workflows

### 1. End-to-end project flow

1. The client calls `POST /v1/threads` to receive a server-generated `thread_<uuid>`, or selects an existing Thread belonging to the current user.
2. The client calls `POST /v1/threads/{thread_id}/runs`, submitting the message, `idempotency_key`, expected Thread version, concurrency strategy, disconnect strategy, and optional `approved_tools`.
3. In one transaction, the Run Service appends the user Message, assistant placeholder, Run, and initial Event, then returns the durable `run_id` and new `thread_version`.
4. `RunAgentExecutor` claims execution using an owner lease and fencing token, then builds the fixed middleware chain and frozen Model Snapshot through `AgentRuntimeFactory`.
5. Based on the active Skill and question, the Agent decides whether to call the Knowledge Base, weather, Web, SQL, Sandbox, or a restricted custom Tool.
6. Tool progress, retrieval status, Message deltas, HITL, and terminal results are first written to the PostgreSQL Event Journal.
7. The client observes SSE through `GET /v1/runs/{run_id}/stream`. After a disconnect it reconnects with `Last-Event-ID` or replays through `/events?after={sequence}`.
8. `message.completed` is the authoritative source for the final answer and `rag_trace`. The system publishes `run.completed`, `run.failed`, or `run.cancelled` only after committing the assistant Message and terminal Run state.
9. `hitl.required` puts the Run in `waiting_input`; the client calls `/resume` to resume the same Checkpoint. Stop calls `/cancel` and continues listening for the authoritative terminal Event.

### 2. End-to-end RAG flow

1. **Complexity planning: `classify_complexity`**
   - Local rules classify obvious short, single-fact questions as simple without calling the planning model.
   - The Fast role in the Model Snapshot classifies other questions as simple or complex in one call.
   - A complex result also returns up to `RAG_MAX_SUBQUERIES` sub-questions, avoiding an additional question-decomposition model call.
2. **Retrieval execution**
   - Simple questions enter `retrieve_initial` for one standard retrieval pass.
   - Complex questions run “retrieval → evidence grading” for their sub-questions concurrently through LangGraph `Send`, bounded by `RAG_MAX_CONCURRENT_SUBQUERIES`.
   - Each target first performs Milvus Hybrid Search on `chunk_level == 3`: Dense + Sparse + RRF.
   - `RETRIEVAL_CANDIDATE_K` controls the candidate pool; if unset, an internal candidate multiplier is used.
   - Only `HybridRetrievalUnsupported` enables Dense fallback for the affected target; other Provider failures are explicit.
   - L3 → L2 → L1 Auto-merging runs over the full candidate pool, with parent chunks read from the version-bound ParentChunk Store.
   - Merged results proceed to reranking. If reranking is unconfigured or the Provider fails, the existing order is retained and the trace records the outcome.
3. **Evidence grading: `grade_documents`**
   - The Grader returns relevance, answerability, ambiguity, confidence, and route in one call.
   - The route leads only to answering, one rewrite, HITL clarification/scope selection, or a no-knowledge ending.
   - A grading Provider failure returns an explicit error; the system does not switch to another grader.
4. **Single-choice rewrite: `rewrite_question`**
   - The Fast role chooses Step-back or HyDE in one structured call.
   - Step-back generates a more abstract question, which is combined with the original for retrieval.
   - HyDE generates a hypothetical answer used only for retrieval; it is not treated as evidence for the final answer.
5. **Second retrieval: `retrieve_rewritten`**
   - The rewritten query gets one more L3 retrieval, Auto-merging, reranking, and evidence re-evaluation pass.
   - Rewriting cannot loop indefinitely; after one rewrite, the flow must answer, clarify, or end with no knowledge.
6. **Answer generation and tracing**
   - The Answer role generates a response using only the final Evidence.
   - `rag_trace` stores the route, rewrite method, first and second results, retrieval mode, degradation code, hierarchy, merge details, RRF score, rerank score, and Provider issues; it does not store private reasoning.

### 3. Document Version ingestion flow

1. The frontend uploads to `POST /documents/upload/async`. The API saves the source object and reserves a Document Version and Index Job in PostgreSQL.
2. The indexing worker claims the Job using a lease, heartbeat, `SKIP LOCKED`, build fingerprint, and execution fence. API restarts do not lose the Job, and a worker with an old fingerprint cannot build a candidate for a new profile.
3. The Document Loader creates three-level chunks with stable version identities. L1/L2 are written to ParentChunk staging, and L3 is written to an isolated Milvus candidate scope.
4. The worker verifies ParentChunk, Milvus, and the exact manifest, then switches `current_version_id` using PostgreSQL CAS.
5. Same-named old versions remain searchable until publication; failure of the new version does not affect the old one.
6. Superseded, failed, and deleted versions enter a persistent cleanup queue. The worker uses a separate lease and database-clock backoff for exact-version physical cleanup.
7. After a worker crash, a RUNNING Job can be rebuilt idempotently; a STAGED Job resumes publication without repeating parsing or vectorization.

### 4. RAG Evaluation Job flow

1. An administrator imports a versioned Dataset that meets the schema through the workbench or `/v1/rag-evaluations/datasets`.
2. When creating a Job, the administrator selects the Dataset, Gate policy, and optional baseline. The service freezes the four-role Model Snapshot, Dataset fingerprint, and retrieval profile.
3. The Evaluation Worker claims the Job with a lease, performs real RAG and answer generation for each Case, and retains Evidence identities and latency observations.
4. The Evaluator produces structured Judge results for correctness, groundedness, relevance, completeness, unsupported claims, and conflict disclosure.
5. The Job aggregates Case metrics, Gate results, and baseline deltas, then persists a report that remains available after the frontend is refreshed.
6. Cancelling a Job stops future Case claims and preserves audit records for completed Cases.

### 5. Milvus 2.5+ native BM25

- The Collection defines `FunctionType.BM25`, using `text` with the Chinese analyzer enabled as input and `sparse_embedding` as output.
- When writing documents, the client submits only raw text and Dense embeddings. Milvus handles tokenization, statistics, sparse feature generation, and `SPARSE_INVERTED_INDEX` maintenance.
- Queries issue Dense and Sparse `AnnSearchRequest`s together, then fuse the two rankings with `RRFRanker`.
- Document Version, Tenant, Knowledge Base, and chunk-level filters all apply in safely constructed Milvus filters to prevent retrieval across versions or scopes.

### 6. Thread memory flow

1. When a Run is created, the user Message and assistant placeholder are appended to PostgreSQL, bound to `thread_id`, `run_id`, and a monotonically increasing sequence.
2. Streaming deltas are only Event projections. On completion, failure, or cancellation, only the corresponding assistant Message is finalized; other history is not rewritten.
3. Within the token budget, Runtime reads original Messages and derived summaries. Original Messages always remain the source of truth.
4. By default, the frontend reads the latest page and uses a `before` cursor to load older Messages; the page displays them in sequence order.
5. The Thread list projects `thread_status`, `active_run_id`, and `active_run_status` separately. Run state does not overwrite the Thread’s own state.
6. Thread version represents the Message append version. It increases for the user and assistant Messages when a Run is created; assistant terminal finalization does not increment it again.

## Production HTTP Interface

Only the canonical Thread / Run / Event Interface is retained. The legacy `/chat`, `/chat/stream`, and `/sessions` compatibility endpoints are no longer available.

### Authentication

- `POST /auth/supabase/exchange`: Validates a Supabase access token, maps `users.zid`, and issues an application session.
- `POST /auth/refresh`: Rotates the Refresh Token and issues a new in-memory Access Token.
- `POST /auth/logout`: Revokes the current device’s Refresh Token and clears the Cookie.
- `POST /auth/logout-all`: Authenticates with an Access Token and revokes all active Refresh Tokens for the user.
- `GET /auth/me`: Returns the current signed-in user and role.

### Thread / Run / Event

- `POST /v1/threads`: Creates a server-generated `thread_<uuid>` with an optional title.
- `GET /v1/threads`: Lists the current user’s Threads and aggregates non-terminal Run projections.
- `GET /v1/threads/{thread_id}/messages?before={sequence}`: Reads the latest page or uses a cursor to load older canonical Messages.
- `DELETE /v1/threads/{thread_id}`: Authoritatively deletes a Thread; returns a conflict if a known or unknown non-terminal Run exists.
- `POST /v1/threads/{thread_id}/runs`: Idempotently creates a durable Run and returns `run_id`, a created flag, and `thread_version`.
- `POST /v1/threads/{thread_id}/runs/stream`: Creates or reuses a Run and immediately returns canonical Event SSE for clients that need to create and observe in one request; it uses the same Run Service and Event Journal.
- `GET /v1/runs/{run_id}`: Reads the authoritative current Run state.
- `GET /v1/runs/{run_id}/events?after={sequence}`: Replays persisted Events in pages.
- `GET /v1/runs/{run_id}/stream`: Subscribes to Event v1 SSE; reconnection supports `Last-Event-ID`.
- `POST /v1/runs/{run_id}/resume`: Resumes the same Checkpoint with a one-time `hitl_token` and idempotency key.
- `POST /v1/runs/{run_id}/cancel`: Requests cancellation of the real backend Run; the client continues waiting for a terminal Event.

### Model and capability control planes

- `GET /v1/models`: Administrators read Model Profiles, four role Assignments, and Provider Secret status.
- `POST /v1/models`, `PUT/DELETE /v1/models/{profile_id}`: Manage Model Profiles.
- `PUT /v1/models/assignments/{role}`: Assign a model to the Answer, Fast, Grader, or Evaluator role.
- `GET /v1/capabilities`: Returns the current account’s visible, Secret-free Skill / Tool catalog, availability, network and resource policies, and approval requirements.
- `GET /v1/capabilities/control-plane`: Administrators read capability configuration; only Secret names and configuration status are returned.
- `POST /v1/capabilities/skills`, `PUT/DELETE /v1/capabilities/skills/{name}`: Manage custom Skills. Built-in Skills can be edited or disabled but not deleted.
- `POST /v1/capabilities/tools`, `PUT/DELETE /v1/capabilities/tools/{name}`: Manage declarative public HTTPS JSON Tools; a Tool cannot be disabled or deleted while a Skill still references it.
- `PUT /v1/capabilities/sql-assistant`: Save SQL Assistant Secret references, allowlists, and budgets.
- `PUT /v1/capabilities/web-research`: Toggle Web Research.

### Documents and indexing jobs

