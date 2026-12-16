import { Inject, Injectable } from '@nestjs/common';
import type { InboundMessage } from '../domain/message.js';
import {
  AGGREGATION_POLICY,
  MESSAGE_BUFFER,
  SCHEDULER,
  type AggregationPolicy,
  type InboundMessagePort,
  type MessageBufferPort,
  type SchedulerPort,
} from '../ports/index.js';

/**
 * Buffers inbound messages and decides when the bot answers:
 * as soon as `maxMessages` are waiting, or after `silenceMs` without a new message.
 * Every new message restarts the silence timer.
 */
@Injectable()
export class AggregateMessagesUseCase implements InboundMessagePort {
  constructor(
    @Inject(MESSAGE_BUFFER) private readonly buffer: MessageBufferPort,
    @Inject(SCHEDULER) private readonly scheduler: SchedulerPort,
    @Inject(AGGREGATION_POLICY) private readonly policy: AggregationPolicy,
  ) {}

  async receive(message: InboundMessage): Promise<void> {
    const size = await this.buffer.push(message);
    const delay = size >= this.policy.maxMessages ? 0 : this.policy.silenceMs;
    await this.scheduler.scheduleTurn(message.conversationId, delay);
  }
}
