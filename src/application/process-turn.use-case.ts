import { Inject, Injectable, Logger } from '@nestjs/common';
import { joinInputs } from '../domain/message.js';
import {
  AGGREGATION_POLICY,
  CHANNEL,
  CONVERSATION_ENGINE,
  CONVERSATION_LOCK,
  MESSAGE_BUFFER,
  SCHEDULER,
  TEAM_HANDOFF,
  type AggregationPolicy,
  type ChannelPort,
  type ConversationEnginePort,
  type ConversationLockPort,
  type MessageBufferPort,
  type SchedulerPort,
  type TeamHandoffPort,
} from '../ports/index.js';

const SUPPORT_FAILURE_TEXT = 'Te derivaremos al equipo de soporte para ayudarte con tu solicitud técnica, acceso u otras consultas relacionadas. Para agilizar tu atención, por favor indícanos tu número de cédula y correo electrónico.';

/** Upper bound for one turn (LLM call included). The lock expires after this. */
export const TURN_LOCK_TTL_MS = 120_000;
/** Retry delay when another turn of the same conversation is still running. */
export const LOCKED_RETRY_MS = 2_000;

export type TurnOutcome = 'empty' | 'locked' | 'answered';

/** Runs one conversation turn with everything buffered so far. Called by the scheduler. */
@Injectable()
export class ProcessTurnUseCase {
  private readonly logger = new Logger(ProcessTurnUseCase.name);

  constructor(
    @Inject(MESSAGE_BUFFER) private readonly buffer: MessageBufferPort,
    @Inject(SCHEDULER) private readonly scheduler: SchedulerPort,
    @Inject(CONVERSATION_LOCK) private readonly lock: ConversationLockPort,
    @Inject(CONVERSATION_ENGINE)
    private readonly engine: ConversationEnginePort,
    @Inject(CHANNEL) private readonly channel: ChannelPort,
    @Inject(AGGREGATION_POLICY) private readonly policy: AggregationPolicy,
    @Inject(TEAM_HANDOFF) private readonly teamHandoff: TeamHandoffPort,
  ) {}

  async execute(conversationId: string): Promise<TurnOutcome> {
    if (!(await this.lock.acquire(conversationId, TURN_LOCK_TTL_MS))) {
      await this.scheduler.scheduleTurn(conversationId, LOCKED_RETRY_MS);
      return 'locked';
    }
    try {
      const messages = await this.buffer.drain(conversationId);
      const input = joinInputs(messages);
      if (input.length === 0) return 'empty';

       let result;
       try {
         result = await this.engine.turn(conversationId, input);
         for (const reply of result.replies) {
           await this.channel.send(conversationId, reply);
         }
         if (result.handoff !== null)
           await this.teamHandoff.handoff(conversationId, result.handoff);
       } catch (error) {
         // Keep the original input for retry/audit; do not log its contents.
         await this.buffer.restore(conversationId, messages);
         try { await this.channel.send(conversationId, { kind: 'text', text: SUPPORT_FAILURE_TEXT }); }
         catch { /* Sending may be the failed adapter; still attempt the handoff. */ }
         try { await this.teamHandoff.handoff(conversationId, 'soporte'); }
         catch { /* Preserve the original failure and buffered messages. */ }
         throw error;
       }

      this.logger.log(
        `turn conversation=${conversationId} in=${messages.length} out=${result.replies.length} handoff=${result.handoff}`,
      );
      return 'answered';
    } finally {
      await this.lock.release(conversationId);
      // Messages that arrived while this turn ran follow the normal aggregation rule.
      const pending = await this.buffer.size(conversationId);
      if (pending > 0) {
        const delay =
          pending >= this.policy.maxMessages ? 0 : this.policy.silenceMs;
        await this.scheduler.scheduleTurn(conversationId, delay);
      }
    }
  }
}
