import type { TeamHandoffPort } from '../../../ports/index.js';

/** Routes each business team to an independently configured handoff adapter. */
export class TeamHandoffRouter implements TeamHandoffPort {
  constructor(private readonly routes: Record<string, string>, private readonly adapters: Record<string, TeamHandoffPort>) {}

  async handoff(conversationId: string, team: string): Promise<void> {
    const route = this.routes[team];
    if (!route) throw new Error(`No handoff route for team ${team}`);
    const adapter = this.adapters[route];
    if (!adapter) throw new Error(`No handoff adapter for route ${route}`);
    await adapter.handoff(conversationId, team);
  }
}
