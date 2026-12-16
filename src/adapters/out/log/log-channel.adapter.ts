import { Logger } from '@nestjs/common';
import type { OutboundMessage } from '../../../domain/message.js';
import type { ChannelPort } from '../../../ports/index.js';

/** Development ChannelPort: prints replies instead of sending them. Used when Chatwoot is not configured. */
export class LogChannel implements ChannelPort {
  private readonly logger = new Logger('LogChannel');

  async send(conversationId: string, message: OutboundMessage): Promise<void> {
    const options =
      message.kind === 'menu'
        ? ` [${message.options.map((o) => o.title).join(' | ')}]`
        : '';
    this.logger.log(`-> ${conversationId}: ${message.text}${options}`);
  }

  async handoff(conversationId: string): Promise<void> {
    this.logger.log(`-> ${conversationId}: HANDOFF to human agents`);
  }
}
