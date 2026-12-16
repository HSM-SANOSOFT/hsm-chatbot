import type {
  InboundMessage,
  MainMenuItem,
  OutboundMessage,
  TurnResult,
} from '../../src/domain/message.js';
import type {
  ChannelPort,
  ConversationEnginePort,
  ConversationLockPort,
  HospitalApiPort,
  MessageBufferPort,
  SchedulerPort,
} from '../../src/ports/index.js';

export class InMemoryBuffer implements MessageBufferPort {
  readonly items = new Map<string, InboundMessage[]>();

  async push(message: InboundMessage): Promise<number> {
    const list = this.items.get(message.conversationId) ?? [];
    if (!list.some((m) => m.externalId === message.externalId))
      list.push(message);
    this.items.set(message.conversationId, list);
    return list.length;
  }
  async size(conversationId: string): Promise<number> {
    return this.items.get(conversationId)?.length ?? 0;
  }
  async drain(conversationId: string): Promise<InboundMessage[]> {
    const list = this.items.get(conversationId) ?? [];
    this.items.delete(conversationId);
    return list;
  }
  async restore(
    conversationId: string,
    messages: InboundMessage[],
  ): Promise<void> {
    this.items.set(conversationId, [
      ...messages,
      ...(this.items.get(conversationId) ?? []),
    ]);
  }
}

export class RecordingScheduler implements SchedulerPort {
  readonly calls: Array<{ conversationId: string; delayMs: number }> = [];
  async scheduleTurn(conversationId: string, delayMs: number): Promise<void> {
    this.calls.push({ conversationId, delayMs });
  }
  get last() {
    return this.calls.at(-1);
  }
}

export class InMemoryLock implements ConversationLockPort {
  readonly held = new Set<string>();
  async acquire(conversationId: string): Promise<boolean> {
    if (this.held.has(conversationId)) return false;
    this.held.add(conversationId);
    return true;
  }
  async release(conversationId: string): Promise<void> {
    this.held.delete(conversationId);
  }
}

export class RecordingChannel implements ChannelPort {
  readonly sent: Array<{ conversationId: string; message: OutboundMessage }> =
    [];
  readonly handoffs: Array<{ conversationId: string; team: string }> = [];
  async send(conversationId: string, message: OutboundMessage): Promise<void> {
    this.sent.push({ conversationId, message });
  }
  async handoff(conversationId: string, team: string): Promise<void> {
    this.handoffs.push({ conversationId, team });
  }
}

export class InMemoryHospitalApi implements HospitalApiPort {
  constructor(readonly items: MainMenuItem[] = []) {}
  async getMainMenu(): Promise<MainMenuItem[]> {
    return this.items;
  }
}

export class StubEngine implements ConversationEnginePort {
  readonly inputs: string[] = [];
  constructor(
    private readonly result: TurnResult = {
      replies: [{ kind: 'text', text: 'ok' }],
      handoff: null,
    },
  ) {}
  async turn(_conversationId: string, input: string): Promise<TurnResult> {
    this.inputs.push(input);
    return this.result;
  }
}

let seq = 0;
export function msg(conversationId: string, text: string): InboundMessage {
  seq += 1;
  return {
    conversationId,
    externalId: `m${seq}`,
    text,
    receivedAt: new Date(0).toISOString(),
  };
}
