# hsm-be-core-coms-chatbot

Santi, el chatbot del Hospital Santamaría. Reemplaza al bot de Botpress con una aplicación propia, autohospedada y escrita en TypeScript.

- **Arquitectura hexagonal** (puertos y adaptadores): el canal es intercambiable. Primer adaptador: Chatwoot (Agent Bot).
- **Motor de conversación:** LangGraph.js. Un hilo por conversación, con estado persistido en PostgreSQL (checkpoints).
- **Agrupación de mensajes:** el bot responde cuando hay 5 mensajes en espera o tras 30 s sin mensajes nuevos (configurable). BullMQ sobre Valkey.
- **LLM:** cualquier endpoint compatible con OpenAI (OmniRoute en el hospital).
- **Stack:** Node 24, NestJS 12 (ESM), pnpm, zod, Vitest, PostgreSQL 18 + pgvector, Valkey 8.

## Flujo de un mensaje

```
Chatwoot ──webhook──▶ ChatwootWebhookController ──▶ AggregateMessagesUseCase
                                                     │  buffer (Valkey) + temporizador (BullMQ)
                                                     ▼
                       5 mensajes o 30 s de silencio ──▶ ProcessTurnUseCase (worker)
                                                     │  lock por conversación
                                                     ▼
                                     LangGraphEngine (checkpoints en Postgres)
                                                     ▼
                                   ChatwootChannel: respuestas / handoff a humano
```

## Estructura

```
src/
  domain/            tipos y reglas puras
  ports/             contratos (puertos) y tokens de inyección
  application/       casos de uso: AggregateMessages, ProcessTurn
  engine/langgraph/  grafo de Santi y LangGraphEngine
  adapters/
    in/   chatwoot/ (webhook), http/ (health, endpoints de desarrollo)
    out/  chatwoot/, valkey/, bullmq/, llm/, log/
  infrastructure.ts  raíz de composición (une puertos y adaptadores)
test/
  support/           fakes en memoria para los casos de uso
  integration/       pruebas contra Postgres y Valkey reales
```

## Desarrollo (devbox hsm-lxc-62)

```bash
cp .env.example .env                       # completar lo necesario; nunca commitear .env
docker compose --profile dev up -d --build # dev + postgres + valkey
docker compose exec dev pnpm install
docker compose exec dev pnpm test          # unitarias
docker compose exec dev pnpm test:integration
docker compose exec dev pnpm start:dev     # http://127.0.0.1:3000
```

También funciona como devcontainer (`.devcontainer/devcontainer.json`) desde VS Code o con `devcontainer up --workspace-folder .`.

Probar sin Chatwoot (las respuestas salen en el log):

```bash
curl -XPOST localhost:3000/dev/messages -H 'content-type: application/json' \
  -d '{"conversationId":"dev:1","text":"hola"}'
curl localhost:3000/dev/graph   # grafo en Mermaid (pegar en mermaid.live)
```

Imagen de ejecución (api y worker por separado):

```bash
docker compose --profile app up -d --build   # api en 127.0.0.1:3001, worker sin HTTP
```

## Conectar Chatwoot

1. Crear un Agent Bot en Chatwoot con URL `https://<host>/webhooks/chatwoot/<CHATWOOT_WEBHOOK_SECRET>`.
2. Asignarlo al inbox de WhatsApp.
3. Poner `CHATWOOT_BASE_URL`, `CHATWOOT_API_TOKEN` (token del Agent Bot) y `CHATWOOT_WEBHOOK_SECRET` en `.env`.

El bot solo atiende conversaciones en estado `pending`. Al hacer handoff, pasa la conversación a `open` para los agentes humanos.

## Pendiente

- Menús y textos desde Postgres (administración de contenido para marketing).
- Flujo real de citas contra `hsm-be-core-common` (HospitalApiPort).
- Base de conocimiento con pgvector para el LLM.
- OpenTelemetry hacia Grafana/Loki.
- Despliegue en producción.
