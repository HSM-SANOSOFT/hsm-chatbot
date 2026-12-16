# AGENTS.md

## This project

Santi, the Hospital Santamaría chatbot. Replaces the Botpress bot. Hexagonal architecture:

- `src/domain/`: plain types and rules. Imports nothing from Nest, LangGraph or adapters.
- `src/ports/index.ts`: every contract plus its DI token. The application layer only knows these.
- `src/application/`: use cases. `AggregateMessagesUseCase` (answer after `AGGREGATION_MAX_MESSAGES` buffered messages or `AGGREGATION_SILENCE_MS` of silence) and `ProcessTurnUseCase` (one turn: drain buffer, run engine, send replies, handoff).
- `src/engine/langgraph/`: the conversation graph (`santi.graph.ts`) and `LangGraphEngine`, which implements `ConversationEnginePort`. One LangGraph thread per conversation; each new input resumes the `awaitInput` interrupt.
- `src/adapters/in/`: Chatwoot Agent Bot webhook, health, dev-only endpoints. `src/adapters/out/`: Chatwoot API, Valkey (buffer, lock), BullMQ (scheduler, worker), OpenAI-compatible LLM (OmniRoute), log channel.
- `src/infrastructure.ts`: composition root. The only place that binds ports to adapters.

Rules:

- New channel = new inbound adapter that maps to `InboundMessage` + a `ChannelPort` implementation. Do not touch the use cases or the graph.
- Use cases never import adapters, LangGraph, ioredis, pg or bullmq. Test them with the fakes in `test/support/in-memory.ts`.
- Never lose a patient message: a failed turn restores the drained messages (`MessageBufferPort.restore`).
- Ignore Chatwoot events you do not handle; never assume `conversation` exists in a payload.
- No patient data (names, phone numbers, message text) in logs beyond the conversation id, and none in memory notes.
- Secrets only in `.env` (git-ignored) or the environment. Never commit them; `.env.template` lists the variables (names only, no values). Never put real hosts, IPs or paths of the hospital network in the repo.
- No third-party telemetry SaaS (the Nest generator added `@nestjs/observe`; it was removed on purpose). Observability goes to the hospital's Grafana/Loki stack.
- Every changed graph node or route gets a focused test alongside its workflow/router (or in `src/engine/langgraph/langgraph-engine.spec.ts` for the engine contract).

## Workflow architecture

Implement each conversational workflow as its own LangGraph subgraph in `src/workflows/<id>/`, with tests alongside it. A router chooses the active workflow for each conversation; keep reusable helpers in a shared kit. The greeter is a reusable workflow configured by a definition, not a one-off graph branch. Preserve the existing hexagonal contracts when adding workflows; every new or changed graph node or route needs a test.

## Development process

Use the repo's Paseo playbooks in `.paseo/plugins/playbooks/`: `feature` for planned changes (plan and human gate unless `plan_approved: yes`), `bugfix` for a failing regression test first, and `chore` for maintenance. `change` is the shared hidden implement/review loop; every playbook starts with `evidence` and ends with `docs` and `record` (OKF entries in `knowledge/`) before the PR. Supply goal, scope, done-when, PR title and a branch named `<type>/<area>-<description>` (lowercase, hyphen-separated); feature also takes a plan path. Each run uses its own worktree. The implementer commits but never pushes or merges, and runs only the tests for what it changed; GitHub CI (`ci.yml`) is the only full suite. Scripts push/open the PR, wait for green CI and then merge automatically (Raul 2026-12-16); a red CI loops back to implement with the failed-job log.

Commands (run inside the devcontainer: `docker compose --profile dev exec dev <cmd>` or `devcontainer exec --workspace-folder . <cmd>`; no coding agent runs inside the container):

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (unit, no services needed)
- `pnpm test:integration` (needs Postgres + Valkey from compose)
- `pnpm start:dev` (APP_ROLE=all: HTTP + worker). `POST /dev/messages {"conversationId":"dev:1","text":"hola"}` simulates a patient; `GET /dev/graph` returns the graph as Mermaid.


## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.


When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.
