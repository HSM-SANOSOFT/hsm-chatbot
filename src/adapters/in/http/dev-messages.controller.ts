import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { z } from 'zod';
import { INBOUND, LANGGRAPH_ENGINE } from '../../../app.tokens.js';
import type { LangGraphEngine } from '../../../engine/langgraph/langgraph-engine.js';
import type { InboundMessagePort } from '../../../ports/index.js';

const DevMessage = z.object({
  conversationId: z.string().min(1).default('dev:1'),
  text: z.string().min(1),
});

/**
 * Development-only endpoints (registered only when NODE_ENV=development):
 * simulate inbound messages without Chatwoot, and view the conversation graph.
 */
@Controller('dev')
export class DevMessagesController {
  constructor(
    @Inject(INBOUND) private readonly inbound: InboundMessagePort,
    @Inject(LANGGRAPH_ENGINE) private readonly engine: LangGraphEngine,
  ) {}

  @Post('messages')
  @HttpCode(202)
  async send(
    @Body() body: unknown,
  ): Promise<{ status: 'queued'; conversationId: string }> {
    const { conversationId, text } = DevMessage.parse(body);
    await this.inbound.receive({
      conversationId,
      externalId: randomUUID(),
      text,
      receivedAt: new Date().toISOString(),
    });
    return { status: 'queued', conversationId };
  }

  /** Mermaid source of the live graph. Paste into https://mermaid.live or a Markdown file. */
  @Get('graph')
  async graph(): Promise<string> {
    return this.engine.mermaid();
  }
}
