import type { OutboundMessage } from '../../domain/message.js';

/** Graph-state update only; the application invokes the channel after sending. */
export function handoff(
  team: string,
  text: string,
): { outbox: OutboundMessage[]; handoffRequested: string } {
  return { outbox: [{ kind: 'text', text }], handoffRequested: team };
}
