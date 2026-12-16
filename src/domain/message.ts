/** A message from a person, already normalised by an inbound channel adapter. */
export interface InboundMessage {
  /** Stable conversation key across channels, e.g. `chatwoot:38277`. */
  conversationId: string;
  /** Channel-native message id, used for idempotency. */
  externalId: string;
  text: string;
  receivedAt: string; // ISO-8601
}

export interface MenuOption {
  id: string;
  title: string;
}

/** Hospital gateway menu item, independent of channel presentation. */
export interface MainMenuItem {
  title: string;
  order: number;
  keyword: string;
}

/** What the bot wants to say. Channel adapters decide how to render each kind. */
export type OutboundMessage =
  | { kind: 'text'; text: string }
  | { kind: 'menu'; text: string; options: MenuOption[] };

/** Result of one conversation turn. */
export interface TurnResult {
  replies: OutboundMessage[];
  /** Symbolic team name; null means no human handoff. */
  handoff: string | null;
}

/** Joins aggregated messages into the single input a turn works on. */
export function joinInputs(messages: InboundMessage[]): string {
  return messages
    .map((m) => m.text.trim())
    .filter((t) => t.length > 0)
    .join('\n');
}
