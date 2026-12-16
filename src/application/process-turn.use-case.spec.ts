import {
  InMemoryBuffer,
  InMemoryLock,
  RecordingChannel,
  RecordingScheduler,
  StubEngine,
  msg,
} from '../../test/support/in-memory.js';
import {
  LOCKED_RETRY_MS,
  ProcessTurnUseCase,
} from './process-turn.use-case.js';

describe('ProcessTurnUseCase', () => {
  const policy = { maxMessages: 5, silenceMs: 30_000 };

  function setup(engine = new StubEngine()) {
    const deps = {
      buffer: new InMemoryBuffer(),
      scheduler: new RecordingScheduler(),
      lock: new InMemoryLock(),
      engine,
      channel: new RecordingChannel(),
    };
    const useCase = new ProcessTurnUseCase(
      deps.buffer,
      deps.scheduler,
      deps.lock,
      deps.engine,
      deps.channel,
      policy,
      deps.channel,
    );
    return { ...deps, useCase };
  }

  it('sends all buffered messages to the engine as one input and relays the replies', async () => {
    const s = setup();
    await s.buffer.push(msg('c1', 'hola'));
    await s.buffer.push(msg('c1', 'quiero una cita'));

    expect(await s.useCase.execute('c1')).toBe('answered');
    expect(s.engine.inputs).toEqual(['hola\nquiero una cita']);
    expect(s.channel.sent).toEqual([
      { conversationId: 'c1', message: { kind: 'text', text: 'ok' } },
    ]);
    expect(await s.buffer.size('c1')).toBe(0);
  });

  it('does nothing when the buffer is empty (stale timer)', async () => {
    const s = setup();
    expect(await s.useCase.execute('c1')).toBe('empty');
    expect(s.engine.inputs).toHaveLength(0);
  });

  it('retries later instead of running two turns of one conversation at once', async () => {
    const s = setup();
    await s.buffer.push(msg('c1', 'hola'));
    await s.lock.acquire('c1');

    expect(await s.useCase.execute('c1')).toBe('locked');
    expect(s.scheduler.last).toEqual({
      conversationId: 'c1',
      delayMs: LOCKED_RETRY_MS,
    });
    expect(await s.buffer.size('c1')).toBe(1);
  });

  it('hands off to a human when the engine asks for it', async () => {
    const s = setup(
      new StubEngine({
        replies: [{ kind: 'text', text: 'Te comunico' }],
        handoff: 'general',
      }),
    );
    await s.buffer.push(msg('c1', 'agente'));

    await s.useCase.execute('c1');
    expect(s.channel.sent).toEqual([
      { conversationId: 'c1', message: { kind: 'text', text: 'Te comunico' } },
    ]);
    expect(s.channel.handoffs).toEqual([{ conversationId: 'c1', team: 'general' }]);
  });

  it('does not hand off when the engine returns null', async () => {
    const s = setup(new StubEngine({ replies: [], handoff: null }));
    await s.buffer.push(msg('c1', 'hola'));

    await s.useCase.execute('c1');
    expect(s.channel.handoffs).toEqual([]);
  });

  it('uses the configured team handoff port independently from the reply channel', async () => {
    const s = setup(new StubEngine({ replies: [{ kind: 'text', text: 'transferencia' }], handoff: 'ventas' }));
    const routed: string[] = [];
    const useCase = new ProcessTurnUseCase(s.buffer, s.scheduler, s.lock, s.engine, s.channel, policy, {
      handoff: async (_conversationId, team) => { routed.push(team); },
    });
    await s.buffer.push(msg('c1', 'cotización'));
    await useCase.execute('c1');
    expect(routed).toEqual(['ventas']);
    expect(s.channel.handoffs).toEqual([]);
  });

  it('releases the lock even when the engine fails', async () => {
    const engine = new StubEngine();
    engine.turn = async () => {
      throw new Error('LLM down');
    };
    const s = setup(engine);
    await s.buffer.push(msg('c1', 'hola'));

    await expect(s.useCase.execute('c1')).rejects.toThrow('LLM down');
    expect(s.lock.held.has('c1')).toBe(false);
    expect(await s.buffer.size('c1')).toBe(1); // message kept for the retry
    expect((await s.buffer.drain('c1')).map((m) => m.text)).toEqual(['hola']);
    expect(s.channel.handoffs).toEqual([{ conversationId: 'c1', team: 'soporte' }]);
    expect(s.channel.sent.at(-1)?.message).toEqual({ kind: 'text', text: 'Te derivaremos al equipo de soporte para ayudarte con tu solicitud técnica, acceso u otras consultas relacionadas. Para agilizar tu atención, por favor indícanos tu número de cédula y correo electrónico.' });
  });

  it('hands adapter failures to support without exposing the request in its fallback', async () => {
    const s = setup();
    s.channel.send = async () => { throw new Error('down'); };
    await s.buffer.push(msg('c1', 'sensitive request'));
    await expect(s.useCase.execute('c1')).rejects.toThrow('down');
    expect(s.channel.handoffs).toEqual([{ conversationId: 'c1', team: 'soporte' }]);
    expect((await s.buffer.drain('c1')).map((m) => m.text)).toEqual(['sensitive request']);
  });
});
