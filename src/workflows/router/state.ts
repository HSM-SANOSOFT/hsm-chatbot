import { Annotation } from '@langchain/langgraph';
import type { MainMenuItem, OutboundMessage } from '../../domain/message.js';

/** Serializable reset because checkpoint writes go to Postgres. */
export const OUTBOX_RESET = { reset: true } as const;

export const SantiState = Annotation.Root({
  input: Annotation<string>(),
  outbox: Annotation<OutboundMessage[], OutboundMessage[] | typeof OUTBOX_RESET>({
    reducer: (previous, next) => Array.isArray(next) ? previous.concat(next) : [], default: () => [],
  }),
  handoffRequested: Annotation<string | null>({ reducer: (_previous, next) => next, default: () => null }),
  activeWorkflowId: Annotation<string>({ reducer: (_previous, next) => next, default: () => '' }),
  greeterPhase: Annotation<'firstMessage' | 'menu'>({ reducer: (_previous, next) => next, default: () => 'firstMessage' }),
  lastWorkflowId: Annotation<string>({ reducer: (_previous, next) => next, default: () => '' }),
  menuItems: Annotation<MainMenuItem[]>({ reducer: (_previous, next) => next, default: () => [] }),
  menuPage: Annotation<number>({ reducer: (_previous, next) => next, default: () => 0 }),
  ended: Annotation<boolean>({ reducer: (_previous, next) => next, default: () => false }),
  workflowData: Annotation<Record<string, string>>({ reducer: (_previous, next) => next, default: () => ({}) }),
});
export type SantiStateType = typeof SantiState.State;
