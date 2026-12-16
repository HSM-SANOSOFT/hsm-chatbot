import type {
  InboundMessage,
  MainMenuItem,
  OutboundMessage,
  TurnResult,
} from '../domain/message.js';

/*
 * Ports: the only contracts the application layer knows about.
 * Adapters under src/adapters implement the outbound ones; tests use in-memory fakes.
 */

// ---- Inbound -------------------------------------------------------------

/** Entry point for every channel adapter (Chatwoot today, others later). */
export interface InboundMessagePort {
  receive(message: InboundMessage): Promise<void>;
}

// ---- Outbound ------------------------------------------------------------

/** Talks back to the person through whatever channel the conversation lives in. */
export interface ChannelPort {
  send(conversationId: string, message: OutboundMessage): Promise<void>;
}

/** Channel-neutral business-team handoff, routed to the adapter configured for that team. */
export interface TeamHandoffPort {
  handoff(conversationId: string, team: string): Promise<void>;
}

/** Fetches the main hospital menu; the caller provides a fallback on failure. */
export interface HospitalApiPort {
  getMainMenu(): Promise<MainMenuItem[]>;
}

/** Per-conversation buffer of messages waiting for the next turn. */
export interface MessageBufferPort {
  /** Appends the message and returns the buffer size. Duplicate externalIds are ignored. */
  push(message: InboundMessage): Promise<number>;
  size(conversationId: string): Promise<number>;
  /** Atomically returns and clears the buffer. */
  drain(conversationId: string): Promise<InboundMessage[]>;
  /** Puts drained messages back at the front (failed turn), bypassing duplicate detection. */
  restore(conversationId: string, messages: InboundMessage[]): Promise<void>;
}

/** Durable timers. A conversation has at most one pending turn. */
export interface SchedulerPort {
  /** Replaces any pending turn for this conversation with one that runs after delayMs. */
  scheduleTurn(conversationId: string, delayMs: number): Promise<void>;
}

/** Short mutual exclusion so one conversation never runs two turns at once. */
export interface ConversationLockPort {
  acquire(conversationId: string, ttlMs: number): Promise<boolean>;
  release(conversationId: string): Promise<void>;
}

/** The conversation brain (LangGraph today). Keeps its own per-conversation state. */
export interface ConversationEnginePort {
  turn(conversationId: string, input: string): Promise<TurnResult>;
}

// ---- DI tokens -------------------------------------------------------------

export const CHANNEL = Symbol('ChannelPort');
export const TEAM_HANDOFF = Symbol('TeamHandoffPort');
export const HOSPITAL_API = Symbol('HospitalApiPort');
export const MESSAGE_BUFFER = Symbol('MessageBufferPort');
export const SCHEDULER = Symbol('SchedulerPort');
export const CONVERSATION_LOCK = Symbol('ConversationLockPort');
export const CONVERSATION_ENGINE = Symbol('ConversationEnginePort');
export const AGGREGATION_POLICY = Symbol('AggregationPolicy');

export interface AggregationPolicy {
  maxMessages: number;
  silenceMs: number;
}
