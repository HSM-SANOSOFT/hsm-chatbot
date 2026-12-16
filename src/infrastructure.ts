import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import type { Provider } from '@nestjs/common';
import { Redis } from 'ioredis';
import pg from 'pg';
import {
  BullMqScheduler,
  createTurnQueue,
} from './adapters/out/bullmq/bullmq-scheduler.adapter.js';
import { ChatwootChannel } from './adapters/out/chatwoot/chatwoot-channel.adapter.js';
import { createAnswer } from './adapters/out/llm/openai-compatible-answer.js';
import { LogChannel } from './adapters/out/log/log-channel.adapter.js';
import {
  ValkeyConversationLock,
  ValkeyMessageBuffer,
} from './adapters/out/valkey/valkey.adapters.js';
import { AggregateMessagesUseCase } from './application/aggregate-messages.use-case.js';
import { ProcessTurnUseCase } from './application/process-turn.use-case.js';
import {
  ENV,
  INBOUND,
  LANGGRAPH_ENGINE,
  REDIS,
  TURN_QUEUE_TOKEN,
  WEBHOOK_SECRET,
} from './app.tokens.js';
import type { Env } from './config/env.js';
import { LangGraphEngine } from './engine/langgraph/langgraph-engine.js';
import { buildSantiGraph } from './engine/langgraph/santi.graph.js';
import {
  AGGREGATION_POLICY,
  CHANNEL,
  CONVERSATION_ENGINE,
  CONVERSATION_LOCK,
  MESSAGE_BUFFER,
  SCHEDULER,
  type AggregationPolicy,
} from './ports/index.js';

export const PG_POOL = Symbol('PgPool');
export const CHECKPOINTER = Symbol('Checkpointer');

/** Postgres schema that holds LangGraph checkpoints, apart from app tables. */
export const CHECKPOINT_SCHEMA = 'langgraph';

/**
 * Composition root: binds every port to its adapter.
 * Swapping a channel or the engine means changing one provider here.
 */
export function infrastructureProviders(env: Env): Provider[] {
  return [
    { provide: ENV, useValue: env },
    { provide: WEBHOOK_SECRET, useValue: env.CHATWOOT_WEBHOOK_SECRET },
    {
      provide: AGGREGATION_POLICY,
      useValue: {
        maxMessages: env.AGGREGATION_MAX_MESSAGES,
        silenceMs: env.AGGREGATION_SILENCE_MS,
      } satisfies AggregationPolicy,
    },

    // BullMQ workers need maxRetriesPerRequest: null on their connection.
    {
      provide: REDIS,
      useFactory: () =>
        new Redis(env.VALKEY_URL, { maxRetriesPerRequest: null }),
    },
    {
      provide: PG_POOL,
      useFactory: () =>
        new pg.Pool({ connectionString: env.DATABASE_URL, max: 10 }),
    },

    {
      provide: CHECKPOINTER,
      inject: [PG_POOL],
      useFactory: async (pool: pg.Pool) => {
        await pool.query(`create schema if not exists ${CHECKPOINT_SCHEMA}`);
        const saver = new PostgresSaver(pool, undefined, {
          schema: CHECKPOINT_SCHEMA,
        });
        await saver.setup();
        return saver;
      },
    },
    {
      provide: LANGGRAPH_ENGINE,
      inject: [CHECKPOINTER],
      useFactory: (checkpointer: PostgresSaver) =>
        new LangGraphEngine(
          buildSantiGraph(
            {
              answer: createAnswer({
                baseUrl: env.LLM_BASE_URL,
                apiKey: env.LLM_API_KEY,
                model: env.LLM_MODEL,
              }),
            },
            checkpointer,
          ),
        ),
    },
    { provide: CONVERSATION_ENGINE, useExisting: LANGGRAPH_ENGINE },

    {
      provide: MESSAGE_BUFFER,
      inject: [REDIS],
      useFactory: (r: Redis) => new ValkeyMessageBuffer(r),
    },
    {
      provide: CONVERSATION_LOCK,
      inject: [REDIS],
      useFactory: (r: Redis) => new ValkeyConversationLock(r),
    },
    {
      provide: TURN_QUEUE_TOKEN,
      inject: [REDIS],
      useFactory: (r: Redis) => createTurnQueue(r),
    },
    {
      provide: SCHEDULER,
      inject: [TURN_QUEUE_TOKEN, REDIS],
      useFactory: (q: ReturnType<typeof createTurnQueue>, r: Redis) =>
        new BullMqScheduler(q, r),
    },
    {
      provide: CHANNEL,
      useFactory: () =>
        env.CHATWOOT_BASE_URL && env.CHATWOOT_API_TOKEN
          ? new ChatwootChannel({
              baseUrl: env.CHATWOOT_BASE_URL,
               apiToken: env.CHATWOOT_API_TOKEN,
              teamIds: env.CHATWOOT_TEAM_IDS,
            })
          : new LogChannel(),
    },

    AggregateMessagesUseCase,
    ProcessTurnUseCase,
    { provide: INBOUND, useExisting: AggregateMessagesUseCase },
  ];
}
