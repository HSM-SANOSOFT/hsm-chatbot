import { timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { INBOUND, WEBHOOK_SECRET } from '../../../app.tokens.js';
import type { InboundMessagePort } from '../../../ports/index.js';
import { mapChatwootWebhook } from './chatwoot.mapper.js';

/**
 * Chatwoot Agent Bot webhook. Configure the bot's outgoing URL as
 * `https://<host>/webhooks/chatwoot/<CHATWOOT_WEBHOOK_SECRET>`.
 * Always answers 200 quickly; the turn itself runs later from the queue.
 */
@Controller('webhooks/chatwoot')
export class ChatwootWebhookController {
  private readonly logger = new Logger(ChatwootWebhookController.name);

  constructor(
    @Inject(INBOUND) private readonly inbound: InboundMessagePort,
    @Inject(WEBHOOK_SECRET) private readonly secret: string | undefined,
  ) {}

  @Post(':secret')
  @HttpCode(200)
  async receive(
    @Param('secret') secret: string,
    @Body() payload: unknown,
  ): Promise<{ status: string }> {
    if (!this.secret || !safeEqual(secret, this.secret)) {
      throw new NotFoundException();
    }
    const mapped = mapChatwootWebhook(payload);
    if (!mapped.ok) return { status: `ignored:${mapped.reason}` };

    await this.inbound.receive(mapped.message);
    this.logger.debug(`queued conversation=${mapped.message.conversationId}`);
    return { status: 'queued' };
  }
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
