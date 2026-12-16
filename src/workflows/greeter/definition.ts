import type { MainMenuItem } from '../../domain/message.js';

export type GreeterAction = { workflow: string } | { handoff: string; text: string };

/** Reusable greeter configuration: no channel-specific identifiers. */
export interface GreeterDefinition {
  id: string;
  greeting: string;
  menu: { source: 'gateway'; fallback: MainMenuItem[] } | { source: 'static'; items: MainMenuItem[] };
  classifyFirstMessage: boolean;
  classificationLabels: readonly string[];
  threshold: number;
  options: Record<string, GreeterAction>;
  advisor: { handoff: string; text: string };
  closing: string;
}
