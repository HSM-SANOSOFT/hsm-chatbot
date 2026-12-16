import type { OutboundMessage } from '../../../domain/message.js';
import type { ChannelPort } from '../../../ports/index.js';
import { parseConversationId } from '../../in/chatwoot/chatwoot.mapper.js';

export interface ChatwootConfig {
  baseUrl: string;
  apiToken: string;
  teamIds: Record<string, number>;
}

/**
 * ChannelPort for Chatwoot (Application API, authenticated with the Agent Bot token).
 * Menus become `input_select` messages; Chatwoot renders them per channel
 * (e.g. a WhatsApp interactive list).
 */
export class ChatwootChannel implements ChannelPort {
  constructor(
    private readonly config: ChatwootConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(conversationId: string, message: OutboundMessage): Promise<void> {
    const { accountId, conversationNumber } =
      parseConversationId(conversationId);
    const body =
      message.kind === 'text'
        ? { content: message.text, message_type: 'outgoing' }
        : {
            content: message.text,
            message_type: 'outgoing',
            content_type: 'input_select',
            content_attributes: {
              items: message.options.map((o) => ({
                title: o.title,
                value: o.id,
              })),
            },
          };
    await this.post(
      `/api/v1/accounts/${accountId}/conversations/${conversationNumber}/messages`,
      body,
    );
  }

  async handoff(conversationId: string, team: string): Promise<void> {
    const teamId = this.config.teamIds[team];
    if (!teamId) throw new Error(`Chatwoot team not configured: ${team}`);
    const { accountId, conversationNumber } =
      parseConversationId(conversationId);
    await this.post(
      `/api/v1/accounts/${accountId}/conversations/${conversationNumber}/assignments`,
      { team_id: teamId },
    );
    // "open" takes the conversation out of the bot's "pending" state so human agents see it.
    await this.post(
      `/api/v1/accounts/${accountId}/conversations/${conversationNumber}/toggle_status`,
      {
        status: 'open',
      },
    );
  }

  private async post(path: string, body: unknown): Promise<void> {
    const res = await this.fetchImpl(new URL(path, this.config.baseUrl), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        api_access_token: this.config.apiToken,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      throw new Error(`Chatwoot ${path} failed: HTTP ${res.status}`);
    }
  }
}
