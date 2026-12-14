import {
  Inject,
  Logger,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Queue, Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Pool } from 'pg';
import { ChatwootWebhookController } from './adapters/in/chatwoot/chatwoot-webhook.controller.js';
import { DevMessagesController } from './adapters/in/http/dev-messages.controller.js';
import { HealthController } from './adapters/in/http/health.controller.js';
import { createTurnWorker } from './adapters/out/bullmq/bullmq-scheduler.adapter.js';
import { ProcessTurnUseCase } from './application/process-turn.use-case.js';
import { REDIS, TURN_QUEUE_TOKEN } from './app.tokens.js';
import type { Env } from './config/env.js';
import { PG_POOL, infrastructureProviders } from './infrastructure.js';

const TURN_WORKER = Symbol('TurnWorker');

/** Closes connections on SIGTERM so containers stop cleanly. */
class Lifecycle implements OnApplicationShutdown {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(TURN_QUEUE_TOKEN) private readonly queue: Queue,
    @Inject(TURN_WORKER) private readonly worker: Worker | null,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue.close();
    await this.redis.quit();
    await this.pool.end();
  }
}

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    const runsApi = env.APP_ROLE !== 'worker';
    const runsWorker = env.APP_ROLE !== 'api';
    const logger = new Logger('AppModule');

    return {
      module: AppModule,
      controllers: runsApi
        ? [
            HealthController,
            ChatwootWebhookController,
            ...(env.NODE_ENV === 'development' ? [DevMessagesController] : []),
          ]
        : [],
      providers: [
        ...infrastructureProviders(env),
        {
          provide: TURN_WORKER,
          inject: [REDIS, ProcessTurnUseCase],
          useFactory: (redis: Redis, processTurn: ProcessTurnUseCase) => {
            if (!runsWorker) return null;
            const worker = createTurnWorker(redis.duplicate(), (id) =>
              processTurn.execute(id),
            );
            worker.on('failed', (job, err) =>
              logger.error(
                `turn failed conversation=${job?.data.conversationId}: ${err.message}`,
              ),
            );
            logger.log('turn worker started');
            return worker;
          },
        },
        Lifecycle,
      ],
    };
  }
}
