import { z } from 'zod';
import type { InboundMessage } from '../../../domain/message.js';

/*
 * Chatwoot Agent Bot webhook payload, reduced to the fields we use.
 * Lenient on purpose: Chatwoot sends many event types, and several of them
 * (conversation_*, contact_*) carry no `conversation` object. Those are ignored,
 * never crashed on (the Botpress integration hit exactly that TypeError).
 */
const MessageCreated = z.object({
  event: z.literal('message_created'),
  id: z.union([z.number(), z.string()]),
  content: z.string().nullish(),
  message_type: z.union([z.literal('incoming'), z.literal(0)]),
  created_at: z.union([z.string(), z.number()]).optional(),
  account: z.object({ id: z.number() }),
  conversation: z.object({
    id: z.number(),
    status: z.string().optional(),
  }),
});

export type IgnoreReason =
  'not-a-message' | 'not-incoming' | 'empty' | 'not-bot-owned';

export type MapResult =
  { ok: true; message: InboundMessage } | { ok: false; reason: IgnoreReason };

export function toConversationId(
  accountId: number,
  conversationNumber: number,
): string {
  return `chatwoot:${accountId}:${conversationNumber}`;
}

export function parseConversationId(conversationId: string): {
  accountId: number;
  conversationNumber: number;
} {
  const match = /^chatwoot:(\d+):(\d+)$/.exec(conversationId);
  if (!match)
    throw new Error(`Not a Chatwoot conversation id: ${conversationId}`);
  return { accountId: Number(match[1]), conversationNumber: Number(match[2]) };
}

export function mapChatwootWebhook(
  payload: unknown,
  now: () => Date = () => new Date(),
): MapResult {
  if ((payload as { event?: unknown })?.event !== 'message_created') {
    return { ok: false, reason: 'not-a-message' };
  }
  const parsed = MessageCreated.safeParse(payload);
  if (!parsed.success) {
    // message_created that is outgoing, or malformed: not ours to answer.
    return { ok: false, reason: 'not-incoming' };
  }
  const p = parsed.data;
  const text = p.content?.trim() ?? '';
  if (text.length === 0) return { ok: false, reason: 'empty' };
  // Only conversations the bot owns. "open" means a human agent has it.
  if (
    p.conversation.status !== undefined &&
    p.conversation.status !== 'pending'
  ) {
    return { ok: false, reason: 'not-bot-owned' };
  }

  const receivedAt =
    typeof p.created_at === 'number'
      ? new Date(p.created_at * 1000).toISOString()
      : (p.created_at ?? now().toISOString());

  return {
    ok: true,
    message: {
      conversationId: toConversationId(p.account.id, p.conversation.id),
      externalId: String(p.id),
      text,
      receivedAt,
    },
  };
}
