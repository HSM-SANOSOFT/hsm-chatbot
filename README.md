# hsm-chatbot

Santi, el chatbot del Hospital Santamaría. Reemplaza al bot de Botpress con una aplicación propia, autohospedada y escrita en TypeScript.

- **Arquitectura hexagonal** (puertos y adaptadores): el canal es intercambiable. Primer adaptador: Chatwoot (Agent Bot).
- **Motor de conversación:** LangGraph.js. Un hilo por conversación, con estado persistido en PostgreSQL (checkpoints).
- **Workflows:** un router conserva el workflow activo por conversación; cada workflow se registra como subgrafo independiente. El primero es un greeter reutilizable configurado para Santi.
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
                         LangGraphEngine → router → greeter/workflow (checkpoints en Postgres)
                                                     ▼
                                   ChatwootChannel: respuestas / handoff a humano
```

## Estructura

```
src/
  domain/            tipos y reglas puras
  ports/             contratos (puertos) y tokens de inyección
  application/       casos de uso: AggregateMessages, ProcessTurn
  engine/langgraph/  composición del grafo y LangGraphEngine
  workflows/
    _kit/           menú paginado, preguntas validadas, clasificación y handoff
    router/         registro de subgrafos y selección del workflow activo
    greeter/        subgrafo reutilizable y definición de Santi
  adapters/
    in/   chatwoot/ (webhook), http/ (health, endpoints de desarrollo)
    out/  chatwoot/, hospital/ (gateway), handoff/, valkey/, bullmq/, llm/, log/
  infrastructure.ts  raíz de composición (une puertos y adaptadores)
test/
  support/           fakes en memoria para los casos de uso
  integration/       pruebas contra Postgres y Valkey reales
```

## Greeter y derivaciones

El greeter saluda y clasifica el primer mensaje. Una categoría reconocida con suficiente confianza omite el menú; si no hay clasificación fiable, ofrece el menú principal. Consulta `common/chatbotMenus/principal` a través de `HospitalApiPort` cuando hay `GATEWAY_URL`; si el gateway falta o falla, usa los ítems estáticos de la definición. Muestra `NOM_COR`, ordena por `ORDEN` y enruta por `PALABRA`. El menú tiene hasta diez filas por página, incluidas Asesor, Salir y los controles de navegación.

Los flujos de citas, documentos, cotizaciones, promociones y quejas todavía no están implementados: esas opciones derivan a un equipo humano según la definición de Santi. Asesor deriva a `general`; Salir envía el mensaje de cierre. Los textos y el mapeo provisional están documentados en [la fuente depurada del greeter](docs/botpress/greeter-source.md); esta implementación no implica que el resto de los flujos de Botpress ya exista. Al agregar uno, regístralo como subgrafo en `src/workflows/<id>/`, cambia su opción en la definición y añade pruebas junto al workflow/router. Los helpers compartidos están en `src/workflows/_kit/`.

## Desarrollo

```bash
cp .env.template .env                      # completar lo necesario; nunca commitear .env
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
4. Configurar `CHATWOOT_TEAM_IDS` como objeto JSON que asocia los nombres simbólicos de equipos a sus IDs numéricos de Chatwoot. Sin un ID para el destino, la derivación falla antes de abrir la conversación. `TEAM_HANDOFF_ROUTES` permite asociar equipos a adaptadores; por ahora solo hay un adaptador de handoff para Chatwoot.

El bot solo atiende conversaciones en estado `pending`. Al hacer handoff, asigna primero el equipo y después pasa la conversación a `open` para los agentes humanos. `GATEWAY_URL` es opcional; sin él se muestra el menú estático. `LLM_BASE_URL` y `LLM_API_KEY` habilitan la clasificación del primer mensaje; sin ellos se muestra el menú.

## Pendiente

- Administración de menús y textos desde Postgres para marketing (el menú principal ya se consulta por gateway cuando está configurado).
- Flujo real de citas contra el backend hospitalario (las opciones actuales derivan a un equipo humano).
- Base de conocimiento con pgvector para el LLM.
- OpenTelemetry hacia Grafana/Loki.
- Despliegue en producción.
