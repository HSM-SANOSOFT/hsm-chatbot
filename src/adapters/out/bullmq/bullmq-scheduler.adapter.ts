import { Queue, Worker, type Job } from 'bullmq';
import type { Redis } from 'ioredis';
import type { SchedulerPort } from '../../../ports/index.js';

export const TURN_QUEUE = 'chatbot-turns';

interface TurnJobData {
  conversationId: string;
}

const pendingKey = (c: string) => `chatbot:pending-turn:{${c}}`;

/**
 * SchedulerPort on BullMQ delayed jobs.
 * Each conversation has at most one pending turn: its job id is stored in Valkey,
 * and scheduling again removes that job before adding the new one (a debounce).
 * If the old job is already running, removal fails harmlessly: the running turn
 * drains the buffer, and the new job later finds it empty.
 */
export class BullMqScheduler implements SchedulerPort {
  constructor(
    private readonly queue: Queue<TurnJobData>,
    private readonly redis: Redis,
  ) {}

  async scheduleTurn(conversationId: string, delayMs: number): Promise<void> {
    const previous = await this.redis.get(pendingKey(conversationId));
    if (previous) await this.queue.remove(previous).catch(() => 0);

    const job = await this.queue.add(
      'turn',
      { conversationId },
      { delay: delayMs, removeOnComplete: true, removeOnFail: 1000 },
    );
    if (job.id) {
      await this.redis.set(
        pendingKey(conversationId),
        job.id,
        'PX',
        delayMs + 60 * 60 * 1000,
      );
    }
  }
}

export function createTurnQueue(connection: Redis): Queue<TurnJobData> {
  return new Queue<TurnJobData>(TURN_QUEUE, { connection });
}

/** Runs queued turns. Concurrency is across conversations; one conversation is serialised by the lock. */
export function createTurnWorker(
  connection: Redis,
  handler: (conversationId: string) => Promise<unknown>,
  concurrency = 8,
): Worker<TurnJobData> {
  return new Worker<TurnJobData>(
    TURN_QUEUE,
    async (job: Job<TurnJobData>) => handler(job.data.conversationId),
    { connection, concurrency },
  );
}
