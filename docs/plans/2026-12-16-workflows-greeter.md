# Workflows and Greeter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task in this playbook's worktree. Steps use checkbox (`- [ ]`) syntax for tracking. Do not implement until the feature plan receives the human gate.

**Goal:** Replace the demo conversation with a reusable workflow kit, a checkpointed workflow router, and a definition-driven Santi greeter that routes menu requests or hands them to the right team.

**Architecture:** Keep one LangGraph thread per conversation and the existing `ConversationEnginePort`/`ProcessTurnUseCase` boundary. The parent graph owns `awaitInput`, a persisted active workflow id, per-turn replies and team-aware handoff; the router delegates to a workflow subgraph, initially the greeter. Bind the gateway, classifier and channel behind ports in `src/infrastructure.ts`, and keep menu/greeter behavior independent of Chatwoot.

**Tech Stack:** Existing TypeScript ESM, NestJS, LangGraph.js with PostgresSaver, Zod, Vitest, Chatwoot HTTP, OpenAI-compatible LLM. Do not add dependencies without necessity. Context7 documentation lookup failed with a monthly quota error during planning; before implementing unfamiliar library calls, verify them against available installed types or official docs.

**Spec:** Approved feature scope and done-when in this playbook request; evidence brief `/root/scratch/evidence/run_ed10b5/brief.md` (outside git, not a production artifact). The plan itself records the operational design decisions; no separate design file exists in this checkout.

## Global constraints and human gate

- Work only in the run worktree; commit each task by explicitly named paths; do not push, merge, deploy, or modify the original checkout. Run only focused affected tests inside the devcontainer; integration needs Postgres and Valkey. GitHub CI owns the full suite.
- Domain and application must not import adapters or LangGraph. Retain drained-message restoration on engine failure. No patient content, names, phones, real hosts/IPs, secrets, network paths or real team IDs in code, tests, logs, commits, docs, or memory.
- An unhandled Chatwoot event is ignored. Every changed graph node and edge gets an adjacent workflow/router or engine test; the old centralized graph spec covers the engine contract and graph rendering.
- **Approval/source prerequisite for literal parity:** Neither this checkout nor the evidence contains the Botpress export, the exact origin text and team mapping of each option, or the exact closing text. The gateway response envelope is also unverified. At the human plan gate, request an approved, redacted Botpress source or authoritative copy/team table and gateway response example/schema (no secrets/patient data) before implementing those mappings. Do not fabricate them or assert Botpress parity. If not supplied, return a concrete blocker to the manager rather than silently ship approximations. Production team IDs remain environment-only.
- Out of scope: identity, appointments, documents, quotes, promotions, complaints workflows, inbox redirects, conversation timeouts, content administration and deployment. The gateway *request* timeout is in scope.

## Approaches

- **Chosen by the approved scope:** Workflow subgraphs plus a registry/router and configured greeter. Preserves per-conversation checkpoints and allows later workflows to be built independently.
- Extend the demo graph with hardcoded branches: smaller initial diff, but repeats navigation and cannot isolate workflows or reuse the greeter; rejected.
- Put routing in the application use case: breaks the engine boundary and makes checkpoint/resume behavior harder to reason about; rejected.

## Review focus

1. Gateway returns non-2xx, malformed or empty entries, or stalls: bounded request and definition fallback, never an empty/unroutable menu (Task 3).
2. A page at the beginning/middle/end after a stale or forged selection: max ten rows including navigation and fixed rows, no accidental handoff (Task 2).
3. Classification emits a label outside the fixed set, insufficient confidence, invalid JSON or network failure: return `unknown` and show the menu (Task 2/4).
4. Checkpoint contains an unregistered workflow id or a resumed message after an exit/handoff: fall back to the greeter with only current-turn replies, no replay of old actions (Task 5).
5. Team name is missing from configuration or assignment fails: fail before opening the conversation and retain an actionable error without logging the patient message (Task 3).

## File map and shared interfaces

- `src/domain/message.ts`, `src/ports/index.ts`: add `MainMenuItem { title: string; order: number; keyword: string }`, `HospitalApiPort.getMainMenu(): Promise<MainMenuItem[]>`, `HOSPITAL_API`, `ChannelPort.handoff(conversationId: string, team: string)` and a team-bearing `TurnResult` (`handoff: string | null` instead of boolean); document that `null` means no handoff. Keep `OutboundMessage` and the use-case boundary intact.
- `src/workflows/_kit/{ask-menu,ask,classify,handoff}.ts` and adjacent `*.spec.ts`: reusable, channel-neutral graph helpers; only domain/ports at their boundaries. `askMenu` yields a menu and resolves a selected id into a keyword/`asesor`/`salir`/page change; `ask` validates with Zod and bounded retries; `classify` accepts a structured-output classifier port and a closed list of labels, with confidence gate and `unknown` fallback; `handoff` emits the origin text and team in graph state, not Chatwoot calls.
- `src/workflows/greeter/{definition,santi.definition,greeter.graph}.ts` and adjacent specs: static fallback, gateway menu normalization, first-message classification, menu navigation, handoffs and exit. `GreeterDefinition` supplies `id`, `greeting`, `menu` (`{source:'gateway', fallback: MainMenuItem[]}` or `{source:'static', items: MainMenuItem[]}`), `classifyFirstMessage`, `options: Record<string, {workflow:string} | {handoff:string; text:string}>`, and closing text. Make `buildGreeterGraph(definition, deps)` return a reusable LangGraph subgraph.
- `src/workflows/router/{registry,router.graph}.ts` and adjacent specs: `WorkflowRegistry` maps ids to subgraphs, `buildRouterGraph(registry, greeterId)` selects persisted `activeWorkflowId`, unknown/exit -> greeter. Only one active workflow per conversation.
- `src/adapters/out/hospital/gateway-hospital-api.adapter.ts`, `src/adapters/out/llm/openai-compatible-classifier.ts`, `src/adapters/out/chatwoot/chatwoot-channel.adapter.ts`, `src/adapters/out/log/log-channel.adapter.ts`, `src/config/env.ts`, `.env.template`, `src/infrastructure.ts`: HTTP boundary, structured label inference, assignment then open, privacy and DI/config.
- `src/engine/langgraph/{santi.graph,langgraph-engine}.ts`: replace regex/demo with parent graph and router/subgraph composition; keep interrupt/resume/outbox reset and thread id. `src/adapters/in/http/dev-messages.controller.ts` need not change unless Mermaid rendering requires it.
- `src/application/process-turn.use-case.ts`, `test/support/in-memory.ts`: pass handoff team through existing port; focused specs next to affected code. `test/integration/infrastructure.int-spec.ts`: Postgres restart. `AGENTS.md` and `.paseo/plugins/playbooks/roles/reviewer/instructions.md`: update test location policy; docs/record steps after implementation own the OKF entry.

### Task 1: Team-aware port and turn semantics

**Files:** Modify `src/domain/message.ts`, `src/ports/index.ts`, `src/application/process-turn.use-case.ts`, `src/application/process-turn.use-case.spec.ts`, `test/support/in-memory.ts`, `src/engine/langgraph/langgraph-engine.ts`, `src/engine/langgraph/langgraph-engine.spec.ts`; replace the demo graph itself in Task 5.

**Interfaces:** Produce `HospitalApiPort.getMainMenu(): Promise<MainMenuItem[]>`, token `HOSPITAL_API`, `ChannelPort.handoff(conversationId: string, team: string): Promise<void>`, `TurnResult.handoff: string | null`. `RecordingChannel.handoffs` records `{ conversationId, team }`.

- [ ] Write tests: a result with `handoff: 'general'` sends replies then passes `('c1','general')`; `null` does not hand off; a failed engine restores all drained messages and unlocks as before.
- [ ] Run focused spec (`docker compose --profile dev exec dev pnpm exec vitest run src/application/process-turn.use-case.spec.ts`); expect failure on missing team contract.
- [ ] Implement port/domain types and use-case/fake changes; temporarily map the old demo boolean handoff to team `general` in `LangGraphEngine` until Task 5 replaces the graph. Preserve the engine-failure restore boundary and avoid introducing channel details in application.
- [ ] Run the focused use-case and engine specs; expect pass. Stage explicit paths, review `git diff --cached --stat` and `--summary`, commit `feat(workflows): carry team-aware handoffs`.

### Task 2: Reusable workflow kit

**Files:** Create `src/workflows/_kit/ask-menu.ts`, `ask-menu.spec.ts`, `ask.ts`, `ask.spec.ts`, `classify.ts`, `classify.spec.ts`, `handoff.ts`, `handoff.spec.ts`.

**Interfaces:** `askMenu(items: MainMenuItem[], page: number, selectedId?: string): { menu: OutboundMessage & {kind:'menu'}; page: number; choice: string | 'asesor' | 'salir' | null }`; `ask<T>(schema: z.ZodType<T>, text: string, attempts: number, maxAttempts: number): {value:T | null; attempts:number; retry:boolean}`; `classify(input: string, labels: readonly string[], infer: (input:string, labels:readonly string[]) => Promise<{label:string; confidence:number}>, threshold: number): Promise<string | 'unknown'>`; `handoff(team: string, text: string): { outbox: OutboundMessage[]; handoffRequested: string }`. Kit functions must be composable in workflow nodes; choose state-safe serialization of page/selection, not closures as checkpoint data. Start with a three-attempt cap for `ask` and a `0.8` confidence threshold for Santi, both covered by tests; these are implementation defaults, not assertions about Botpress settings.

- [ ] Write adjacent tests for ten-row pages, including `Asesor` first, `Salir` last and `Anterior`/`Siguiente` within the ten; select by stable id across pages, reject forged/stale picks, clamp page after menu length changes. Test Zod validation, retry increment/exhaustion, fixed-set classification below/at threshold and on exception/invalid output, and handoff text/team.
- [ ] Run only the four new specs; expect failure before implementation.
- [ ] Implement minimal pure helpers; `askMenu` allocates at most eight dynamic rows on a single page, seven when one navigation row is present, six when both are present; every emitted menu has at most ten rows including the two static rows. Never classify to a label absent from `labels`.
- [ ] Run those specs; expect pass. Stage each created file explicitly, inspect staged stat/summary and commit `feat(workflows): add shared conversation kit`.

### Task 3: Gateway, configuration and channel adapters

**Files:** Create `src/adapters/out/hospital/gateway-hospital-api.adapter.ts` and `.spec.ts`, `src/adapters/out/chatwoot/chatwoot-channel.adapter.spec.ts`; modify `src/adapters/out/chatwoot/chatwoot-channel.adapter.ts`, `src/adapters/out/log/log-channel.adapter.ts`, `src/config/env.ts`, `src/config/env.spec.ts`, `.env.template`, `src/infrastructure.ts`.

**Interfaces:** Gateway adapter implements `HospitalApiPort.getMainMenu()` and GETs `common/chatbotMenus/principal` relative to `GATEWAY_URL`; parses `NOM_COR` -> title, `ORDEN` -> order, `PALABRA` -> keyword, sorts by order, bounds HTTP time; the greeter (Task 4) owns fallback on adapter error. `CHATWOOT_TEAM_IDS` is an env JSON object mapping symbolic team names to positive Chatwoot ids; `GATEWAY_URL` is the configurable base URL (no real host or IP). `ChatwootChannel.handoff(conversationId, team)` resolves configured id, POSTs team assignment, then POSTs status `open`, never the reverse.

- [ ] Write tests for a valid menu with unsorted rows and the documented endpoint response envelope; invalid/missing fields, HTTP failure and timeout reject without leaking payload. Write channel tests for assignment preceding open, missing team id and assignment error preventing open. Add env parsing tests for valid/invalid team mapping and unset optional gateway, plus log-channel redaction checks.
- [ ] Run only the new adapter specs and `src/config/env.spec.ts`; expect failure.
- [ ] Implement gateway parsing/timeout and DI, team-name config, channel assignment sequence and privacy-safe log channel. Inspect the gateway response envelope from the approved source/API contract at implementation time; do **not** guess or hardcode a production-specific envelope. Do not include patient text/menu contents in logs. For dev without a gateway, use static definition fallback through the greeter; do not silently map a production team to a made-up id.
- [ ] Run only those specs; expect pass. Stage named paths, check staged stat/summary and commit `feat(workflows): connect gateway and named Chatwoot teams`.

### Task 4: Reusable greeter and Santi definition

**Files:** Create `src/workflows/greeter/definition.ts`, `santi.definition.ts`, `greeter.graph.ts` and `greeter.graph.spec.ts`; create `src/adapters/out/llm/openai-compatible-classifier.ts` and `.spec.ts` (reuse current LLM config, not answer-only free text).

**Interfaces:** `buildGreeterGraph(definition: GreeterDefinition, deps: {hospitalApi: HospitalApiPort; classify: (input:string, labels:readonly string[]) => Promise<{label:string; confidence:number}>})` composes kit functions and checkpoints its phase (`firstMessage`/`menu`), page and current menu snapshot. The Santi definition uses exactly the approved greeting (`¡Hola! Soy Santi, tu asistente virtual en el Hospital Santamaría, estoy aquí para ayudarte!`), the nine `PALABRA` keys (`COTIZACIONES`, `CITAS MEDICAS`, `RECETAS`, `CERTIFICADOS`, `RESULTADOS`, `DERIVACIONES`, `INFORMACION`, `PROMOCIONES`, `QUEJAS`) and gateway menu; its static fallback carries those same routable keywords with human-readable labels. `Asesor` -> team `general`; `Salir` -> exact approved closing text and exit. A confident first-message match skips the menu, not the greeting; otherwise greeting and menu are sent, then selected option routes/hands off with origin text.

- [ ] First obtain the approved, redacted source for exact per-option origin text, closing message and option-to-team table. If absent, stop and report the blocker; do not infer them from category names. Keep artifact outside git and away from memory/logs.
- [ ] Write adjacent tests for confident match -> chosen action without menu; ambiguous/failed inference -> menu; gateway error/timeout/malformed/empty -> definition static fallback; ordering by `ORDEN` and routing by `PALABRA` (not display title); every Santi option -> its supplied team and literal origin text; Asesor -> general, Salir -> closing and termination, re-entry -> fresh greeter. Test structured-output adapter malformed/exception -> `unknown` through kit without leaking input.
- [ ] Run only greeter/classifier specs; expect failure.
- [ ] Implement definition/subgraph and structured classification using the existing LLM configuration; keep routing tables declarative and classification threshold explicit in definition. Ensure a failed gateway does not fail a turn; snapshot the menu for selection across turns and avoid recomputing page ids against a changed gateway response.
- [ ] Run those specs; expect pass. Stage named paths, check staged stat/summary and commit `feat(workflows): add definition-driven Santi greeter`.

### Task 5: Router, graph replacement and checkpoint continuity

**Files:** Create `src/workflows/router/registry.ts`, `router.graph.ts`, `router.graph.spec.ts`; modify `src/engine/langgraph/santi.graph.ts`, `langgraph-engine.ts`, `langgraph-engine.spec.ts`, `src/infrastructure.ts`, `test/integration/infrastructure.int-spec.ts`; update any affected fake/result assertions from Task 1.

**Interfaces:** `WorkflowRegistry` registers `id -> compiled workflow subgraph`; `buildRouterGraph(registry, greeterId)` delegates exactly one active workflow, preserves `activeWorkflowId` across `awaitInput`, and resets it to greeter when a workflow exits/unknown id is read. `buildSantiGraph(deps, checkpointer)` composes router with greeter and retains existing `thread_id = conversationId`, `OUTBOX_RESET` and interrupt/resume mechanics. `LangGraphEngine.turn()` returns team name or `null`; `mermaid()` exposes router and greeter. A completed handoff ends the thread; a normal workflow exit returns to greeter.

- [ ] Write router/engine tests for registered workflow continuity on two turns, unknown id fallback, exit to greeter, isolated conversations, no old outbox or repeated handoff after restart, and Mermaid containing router and greeter node names. Adapt `src/engine/langgraph/langgraph-engine.spec.ts` to remove demo regex assertions. Change Postgres integration test to checkpoint a non-greeter active workflow, reconstruct saver/graph/engine on the same DB, then assert next input resumes that workflow rather than greeting. Add a focused `/dev/graph` controller/HTTP assertion if Mermaid alone does not prove the endpoint.
- [ ] Run only router/engine specs; expect failure. Run the focused Postgres integration spec inside the devcontainer with services when available; expect failure against demo state.
- [ ] Implement graph composition, DI and engine state propagation. Preserve reset/restore semantics and keep state JSON-serializable. Inspect installed LangGraph APIs/official docs before introducing new subgraph/checkpoint operations (Context7 was unavailable during planning).
- [ ] Run router/engine specs and the focused integration spec with Postgres/Valkey; expect pass. If services are unavailable, report integration as unverified rather than claiming pass. Stage named paths, check staged stat/summary and commit `feat(workflows): route checkpointed conversations`.

### Task 6: Policy and focused final verification

**Files:** Modify `AGENTS.md`, `.paseo/plugins/playbooks/roles/reviewer/instructions.md`; no new workflow code unless a focused test exposes a defect. The later playbook `docs` and `record` steps own documentation and OKF entries in `knowledge/`.

**Interfaces:** Both instructions require a test for each changed graph node/route, alongside its workflow/router (or in the engine spec for the engine itself), not exclusively in `langgraph-engine.spec.ts`.

- [ ] Update both instructions consistently and confirm no requirement contradicts adjacent workflow tests. Inspect changed paths for prohibited real endpoints, IDs, secrets and patient data; ensure unknown Chatwoot events remain ignored.
- [ ] Run focused changed unit specs and relevant typecheck/lint for changed code inside the devcontainer; run only the focused restart integration test with services. Do not run the entire suite locally; CI owns it. Record exact commands/results and any unavailable service for the manager.
- [ ] Review `git diff` and `git diff --cached --summary` for accidental submodule deletions or scope creep. Stage just the two instruction files, review staged stat/summary and commit `docs(workflows): align graph test policy`.

## Gate handoff

Present this plan at the feature gate. The only material needed before the literal Santi mapping can be implemented is an authoritative, sanitized Botpress origin-text/closing/team table and the gateway response shape; no production URL, secrets, patient information or numeric team IDs are needed in git. Once approved and supplied, execute Tasks 1–6 in order in this isolated worktree; do not push or merge from this step.
