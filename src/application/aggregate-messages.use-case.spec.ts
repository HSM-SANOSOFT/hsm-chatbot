import {
  InMemoryBuffer,
  RecordingScheduler,
  msg,
} from '../../test/support/in-memory.js';
import { AggregateMessagesUseCase } from './aggregate-messages.use-case.js';

describe('AggregateMessagesUseCase', () => {
  const policy = { maxMessages: 5, silenceMs: 30_000 };

  function setup() {
    const buffer = new InMemoryBuffer();
    const scheduler = new RecordingScheduler();
    return {
      buffer,
      scheduler,
      useCase: new AggregateMessagesUseCase(buffer, scheduler, policy),
    };
  }

  it('restarts the 30 s silence timer on each of the first 4 messages', async () => {
    const { scheduler, useCase } = setup();
    for (let i = 1; i <= 4; i++) await useCase.receive(msg('c1', `parte ${i}`));

    expect(scheduler.calls).toHaveLength(4);
    expect(scheduler.calls.every((c) => c.delayMs === 30_000)).toBe(true);
  });

  it('answers immediately once 5 messages are waiting', async () => {
    const { scheduler, useCase } = setup();
    for (let i = 1; i <= 5; i++) await useCase.receive(msg('c1', `parte ${i}`));

    expect(scheduler.last).toEqual({ conversationId: 'c1', delayMs: 0 });
  });

  it('keeps conversations independent', async () => {
    const { buffer, useCase } = setup();
    await useCase.receive(msg('c1', 'hola'));
    await useCase.receive(msg('c2', 'hola'));

    expect(await buffer.size('c1')).toBe(1);
    expect(await buffer.size('c2')).toBe(1);
  });

  it('ignores a redelivered webhook (same externalId)', async () => {
    const { buffer, useCase } = setup();
    const m = msg('c1', 'hola');
    await useCase.receive(m);
    await useCase.receive(m);

    expect(await buffer.size('c1')).toBe(1);
  });
});
