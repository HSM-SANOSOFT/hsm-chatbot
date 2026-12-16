import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { InboundMessage } from '../../../domain/message.js';
import type {
  ConversationLockPort,
  MessageBufferPort,
} from '../../../ports/index.js';

const PREFIX = 'chatbot';
/** Buffers and duplicate markers expire if a conversation goes quiet. */
const BUFFER_TTL_S = 24 * 60 * 60;

const key = {
  buffer: (c: string) => `${PREFIX}:buf:{${c}}`,
  seen: (c: string) => `${PREFIX}:seen:{${c}}`,
  lock: (c: string) => `${PREFIX}:lock:{${c}}`,
};

// SADD the externalId; only if it is new, RPUSH the message. Returns the list length.
const PUSH_SCRIPT = `
local added = redis.call('SADD', KEYS[2], ARGV[1])
if added == 1 then
  redis.call('RPUSH', KEYS[1], ARGV[2])
end
redis.call('EXPIRE', KEYS[1], ARGV[3])
redis.call('EXPIRE', KEYS[2], ARGV[3])
return redis.call('LLEN', KEYS[1])
`;

// Delete the lock only if we still own it.
const RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export class ValkeyMessageBuffer implements MessageBufferPort {
  constructor(private readonly redis: Redis) {}

  async push(message: InboundMessage): Promise<number> {
    const c = message.conversationId;
    const size = await this.redis.eval(
      PUSH_SCRIPT,
      2,
      key.buffer(c),
      key.seen(c),
      message.externalId,
      JSON.stringify(message),
      BUFFER_TTL_S,
    );
    return Number(size);
  }

  async size(conversationId: string): Promise<number> {
    return this.redis.llen(key.buffer(conversationId));
  }

  async drain(conversationId: string): Promise<InboundMessage[]> {
    const k = key.buffer(conversationId);
    const result = await this.redis.multi().lrange(k, 0, -1).del(k).exec();
    const raw = (result?.[0]?.[1] as string[] | undefined) ?? [];
    return raw.map((r) => JSON.parse(r) as InboundMessage);
  }

  async restore(
    conversationId: string,
    messages: InboundMessage[],
  ): Promise<void> {
    if (messages.length === 0) return;
    const k = key.buffer(conversationId);
    // LPUSH reverses its arguments, so push in reverse to keep the original order.
    const payload = [...messages].reverse().map((m) => JSON.stringify(m));
    await this.redis
      .multi()
      .lpush(k, ...payload)
      .expire(k, BUFFER_TTL_S)
      .exec();
  }
}

export class ValkeyConversationLock implements ConversationLockPort {
  /** Lock tokens owned by this process, so release never frees another process's lock. */
  private readonly tokens = new Map<string, string>();

  constructor(private readonly redis: Redis) {}

  async acquire(conversationId: string, ttlMs: number): Promise<boolean> {
    const token = randomUUID();
    const ok = await this.redis.set(
      key.lock(conversationId),
      token,
      'PX',
      ttlMs,
      'NX',
    );
    if (ok !== 'OK') return false;
    this.tokens.set(conversationId, token);
    return true;
  }

  async release(conversationId: string): Promise<void> {
    const token = this.tokens.get(conversationId);
    if (!token) return;
    this.tokens.delete(conversationId);
    await this.redis.eval(RELEASE_SCRIPT, 1, key.lock(conversationId), token);
  }
}
