import { Logger } from '@nestjs/common';
import type { OutboundMessage } from '../../../domain/message.js';
import type { ChannelPort } from '../../../ports/index.js';

/** Development ChannelPort: prints replies instead of sending them. Used when Chatwoot is not configured. */
export class LogChannel implements ChannelPort {
  private readonly logger = new Logger('LogChannel');

  async send(conversationId: string, message: OutboundMessage): Promise<void> {
    this.logger.log(`-> ${conversationId}: reply kind=${message.kind}`);
  }

  async handoff(conversationId: string, _team: string): Promise<void> {
    this.logger.log(`-> ${conversationId}: HANDOFF to human agents`);
  }
}
