# Frontend AGENTS.md

This document applies to `frontend/`，And inherit the repository root directory. `AGENTS.md`。Peer `CLAUDE.md` Imports only this document. `src/events/` Keep reading `src/events/AGENTS.md`；Cross-end field changes read first `../contracts/AGENTS.md`。

## Technology

- Vue 3.5、TypeScript 5.9、Pinia、Axios、Vite 8、Sass。
- Markdown/Code Display Usage Existing `marked`、DOMPurify、Highlight.js paths;do not add uncleaned `v-html`。
- Test：Vitest + jsdom；Browser E2E：Playwright Chromium。
- Node：`^20.19.0 || >=22.12.0`；CI Use Node 22；The package manager is locked npm 10。

## Command

```bash
cd frontend
npm ci
npm run dev

# Focus/General quality
npm run format:check
npm run lint
npm run typecheck
npm run test:unit
npm run build:check

# Browser Processes
npm run test:e2e:install
npm run test:e2e
```

Dependency must be passed. npm Update `package.json` with `package-lock.json`，Do not change your hands. lockfile。Production dependent on change of operation `npm audit --omit=dev --audit-level=high`。

## Catalogue and status ownership

```text
frontend/src/
├── App.vue                     # Root Shell and as required page
├── auth/session.ts             # Memory Access Token、refresh Coordination, withdrawal and revocation
├── stores/auth.ts              # Login Subject and Authentication View Status
├── stores/threads.ts           # Thread List, Switch, Delete
├── stores/runs.ts              # durable Run、cursor、Replay、HITL、Cancel
├── stores/chat.ts              # Run Event → assistant Message/RAG Step Projection
├── stores/documents.ts         # Document And build/Cleaning Job
├── stores/models.ts            # Model control plane
├── stores/capabilityAdmin.ts   # Skill/Tool Management Status
├── stores/evaluations.ts       # Dataset/Job/Case/Trends
├── events/runEventStream.ts    # Event v1 SSE Parsing and Restoration
├── events/runEventReducer.ts   # sequence Validate, weight and certainty projection
├── runs/runClient.ts           # Run HTTP Interface
├── threads/                    # Thread ID with client helpers
├── capabilities/              # Competency Directory Client & Type
├── components/                # Page/Component
├── types/generated/           # From contracts Generate, no hand-change.
└── utils/                     # API/Public error etc. common helper
```

Server state、Certification and long life cycle timer By Store/Special purpose Module owns. Component is responsible for dyeing and user events and is not copied in multiple components refresh、SSE、Rotation, retry or cancel the status machine。

## Browser Authentication

- Registration/Login Passes Supabase Auth；Browser only configured `VITE_SUPABASE_URL` with
  `VITE_SUPABASE_PUBLISHABLE_KEY`，Supabase session Do not last. Backend `/auth/supabase/exchange`
  Authentication Supabase Identity, press `users.zid` Map local users and issue application sessions; client submissions cannot be trusted role。
- Access Token Save only in `auth/session.ts` , by `Authorization: Bearer` Use。
- Page Call Restore `/auth/refresh`，Refresh Token Only by HttpOnly Cookie Carry。
- Allow `sessionStorage` All that's left to save is...“To be withdrawn tombstone”Wait, wait, wait. credential Coordinated emblems;not to be kept token。
- Same Tab refresh Use share Promise；Support Web Locks . Recheck after locking generation、tombstone、Old token and username subject。
- Axios Yeah. 401 Most multiple attempts, and only one request remains the same access token/username Use refreshing results。
- Cleanup on login subject change or exit Thread、Run、Document、Model、Capability、Evaluation Status and timer/AbortController；I cannot let you. A User Request Into B User Status。

Backend authentication protocol changes and read at the same time `../backend/auth/AGENTS.md` And complete the back and back competitive test.。

## Thread、Run with Event Data stream

The formal process is...：

```text
create/reserve Run
→ Receive Event v1 SSE
→ Validation run_id/thread_id/schema/sequence
→ reducer Projection Success
→ Push! cursor
→ Message/Timeline/Artifact View
```

- Use `/v1/threads/{thread_id}/runs/stream` Create and get `X-Run-ID`、`X-Thread-Version`；Use on Restore `Last-Event-ID`。
- Event It must be continuous. Repeat. sequence heavy; gap triggers retryable protocol error/We cannot jump and push. cursor。
- Just... `onEvent`/reducer Update after success `lastSequence` and sustainability cursor。
- `run.completed`、`run.failed`、`run.cancelled` Yes. terminal；`message.completed` Responsible assistant Message Text/State, there is no substitute for one another.。
- Close reader、AbortController、Toggle page or browser breakup only to stop observing and not cancel the backend Run。
- “Stop”Operation Request Backend cancel，UI Displayable `cancelling`，But we must wait for authority. terminal Event Show only cancelled。
- HITL Clear/It is the same thing. Run；Do not create a second alternative as a new regular message. Run。

## Event Projection

`src/events/AGENTS.md` Have specific protocol rules. Cross-end Event Type or data Shape changes must：

1. Modify `../contracts/run_event_v1.json` Or add schema version；
2. Run Generator；
3. Update parser、reducer、store/Component；
4. Add Backend contract/event Test & Frontend stream/reducer Test。

Unknown Event Type can be recorded for forward observation, but cannot disrupt the known state; unknown schema version Response fail-closed。

## Store Agreed with component

- Store action Responsible for the life cycle of the request and its heavyness、AbortController、timer and typed error；Component does not simply disperse fetch/axios Status machine。
- Account Field Store It must be provided for the clean-up of the entrance and auth subject Call on Change。
- Component props/emits Use clear and cross-modular objects TypeScript types;avoidance `any`、Double assertion and back-end original. JSON Directly dyed.。
- Use existing open error map; user files are not shown endpoint、Original anomaly、Secret、policy Details or model private reasoning。
- Thinking/Retrieval Component displays are public only RAG Trace：Route, stage, source, rating, downgrade and time-consuming, not displayed chain of thought。
- Tool timeline Normal `ALLOW` Not to act as a warning; to display only actionable refusals, pending approvals, failures and visible downgrading。

## HTML、Markdown with URL Clear.

- Reuse Existing Markdown sanitizer and URL processing path;prohibiting direct modeling/Tool/Document HTML Give it to me. `v-html`。
- External URL、artifact URI and downLoading  address is generated by backend authorized identity; frontend does not accept protected download from any string or fetch Objective。
- No absolute path to the server、opaque internal URI or raw Tool argument Exposure to User。
- Use new window links appropriately `rel`；Download and artifact View still requires service recognition。

## Performance and Construction

`npm run build:check` Perform type checks simultaneously、Vite build and bundle budget。Current gate restricted entrances JS、Single chunk、stylesheet And initial gzip Total. Prioritize static when failure import、Route ownership、code split or language package;not to raise the threshold only。

Administrator control and heavy pages should continue to be loaded as required; do not loadLLM Models、Capability Management or administration Evaluation Workbench Pull back the headscreen. bundle。

## Test Policy

- Pure Status/Protocol Logic Use Same Directory `*.spec.ts`，Override success, malformation input, repetition/Gaps, Finals and Competitions。
- Store Test Usage fake API/timer，Validation of account switching, rounding off, number of retries and stale response。
- Component test to verify the user ' s visible behaviour, not dependent on private realization details。
- Playwright E2E Use route mock，Overwrite Unlogged Shell with `create Run → Event stream → reducer → assistant Message` The real browser projector, not dependent on local models/Database/Redis/Milvus。
- Do not make yourself comfortable. `setTimeout` Rehabilitation flaky；Wait for clarity. DOM、Store or Promise conditions, and use fake timers Deal with retreat。

## Validate by Change Type

| Change           | Minimum Authentication                                                         |
| -------------- | ---------------------------------------------------------------- |
| Auth/session   | `session.spec.ts` + auth Store/401 Test                          |
| Event/Run      | `runEventStream.spec.ts` + `runEventReducer.spec.ts` + Run Store |
| Store          | Correspond Store Single measure, en cleanup/stale response                       |
| Component           | Component Single Measure + typecheck；Key processes plus E2E                             |
| Styles/Route/Dependency | format/lint/typecheck/build:check                                |
| Contract       | Generator + Back and Back consumer Test                                    |

## Document Update

Update of user access, mode of operation or control behaviour `../README.md`。Front-end data streams, commands、Store ownership or changes in security constraints; not in AGENTS to copy each detail of the list of components。

## Code Review Rules

### Local state impersonating service-based fact

- Stop UI Yes. Event Front Run/Message Tags terminal、Quit the flow and clear the authoritative content when it is reconnected。
  Secure Path：Event reducer One-way Projection，cursor Replay，cancel Show Transition Status Only。

### Cross-account stale response

- Stops old accounts. refresh、401 retry、Interrogation or other Event Backup to New Account Store。
  Secure Path：generation/subject/token Inspection、AbortController、Store cleanup And competitive tests.。

### The protocol is loosely deciphered.

- Stop Missing schema/run/thread/sequence It is... Event Acceptable, move on after the gap cursor、or unknown schema Guess Parsing。
  Safe path: border is strictly verified, known version Internal pair unknown type Forward Compatibility。

### No contents cleaned

- Stop raw model/Tool/Document HTML、Any URL or internal path entry DOM。
  Secure path: existing sanitizer、Service-end authorization URI And the user visible dissensitization model。
