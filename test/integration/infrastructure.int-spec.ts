import { randomUUID } from 'node:crypto';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { Redis } from 'ioredis';
import pg from 'pg';
import {
  BullMqScheduler,
  createTurnQueue,
  createTurnWorker,
} from '../../src/adapters/out/bullmq/bullmq-scheduler.adapter.js';
import {
  ValkeyConversationLock,
  ValkeyMessageBuffer,
} from '../../src/adapters/out/valkey/valkey.adapters.js';
import { AggregateMessagesUseCase } from '../../src/application/aggregate-messages.use-case.js';
import { ProcessTurnUseCase } from '../../src/application/process-turn.use-case.js';
import { LangGraphEngine } from '../../src/engine/langgraph/langgraph-engine.js';
import { buildSantiGraph } from '../../src/engine/langgraph/santi.graph.js';
import { END, START, StateGraph } from '@langchain/langgraph';
import { WorkflowRegistry } from '../../src/workflows/router/registry.js';
import { SantiState } from '../../src/workflows/router/state.js';
import { santiGreeter } from '../../src/workflows/greeter/santi.definition.js';
import { RecordingChannel, StubEngine, msg } from '../support/in-memory.js';

const DATABASE_URL = process.env.DATABASE_URL;
const VALKEY_URL = process.env.VALKEY_URL;
if (!DATABASE_URL || !VALKEY_URL)
  throw new Error('Set DATABASE_URL and VALKEY_URL');

const conv = () => `it:${randomUUID()}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Valkey adapters', () => {
  const redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: null });
  afterAll(() => redis.quit());

  it('buffers in order, ignores duplicates, drains atomically and restores in order', async () => {
    const buffer = new ValkeyMessageBuffer(redis);
    const c = conv();
    const a = msg(c, 'a');
    const b = msg(c, 'b');

    expect(await buffer.push(a)).toBe(1);
    expect(await buffer.push(a)).toBe(1); // redelivered webhook
    expect(await buffer.push(b)).toBe(2);

    const drained = await buffer.drain(c);
    expect(drained.map((m) => m.text)).toEqual(['a', 'b']);
    expect(await buffer.size(c)).toBe(0);

    await buffer.push(msg(c, 'c'));
    await buffer.restore(c, drained);
    expect((await buffer.drain(c)).map((m) => m.text)).toEqual(['a', 'b', 'c']);
  });

  it('lock is exclusive and released only by its owner', async () => {
    const c = conv();
    const one = new ValkeyConversationLock(redis);
    const two = new ValkeyConversationLock(redis);

    expect(await one.acquire(c, 5_000)).toBe(true);
    expect(await two.acquire(c, 5_000)).toBe(false);
    await two.release(c); // not the owner: no effect
    expect(await two.acquire(c, 5_000)).toBe(false);
    await one.release(c);
    expect(await two.acquire(c, 5_000)).toBe(true);
    await two.release(c);
  });
});

describe('BullMQ scheduler + aggregation (5 messages or silence)', () => {
  const redis = new Redis(VALKEY_URL, { maxRetriesPerRequest: null });
  const queue = createTurnQueue(redis);
  const policy = { maxMessages: 5, silenceMs: 400 };
  const buffer = new ValkeyMessageBuffer(redis);
  const scheduler = new BullMqScheduler(queue, redis);
  const engine = new StubEngine();
  const channel = new RecordingChannel();
  const processTurn = new ProcessTurnUseCase(
    buffer,
    scheduler,
    new ValkeyConversationLock(redis),
    engine,
    channel,
    policy,
    channel,
  );
  const aggregate = new AggregateMessagesUseCase(buffer, scheduler, policy);
  const worker = createTurnWorker(redis.duplicate(), (id) =>
    processTurn.execute(id),
  );

  beforeEach(() => {
    engine.inputs.length = 0;
  });
  afterAll(async () => {
    await worker.close();
    await queue.close();
    await redis.quit();
  });

  it('waits for silence: 3 quick messages become one turn', async () => {
    const c = conv();
    for (const t of ['hola', 'quiero', 'una cita']) {
      await aggregate.receive(msg(c, t));
      await sleep(100); // less than the silence window
    }
    await sleep(200);
    expect(engine.inputs).toEqual([]); // still within the silence window
    await sleep(800);
    expect(engine.inputs).toEqual(['hola\nquiero\nuna cita']);
  });

  it('answers at once when 5 messages are waiting, without waiting for silence', async () => {
    const c = conv();
    for (let i = 1; i <= 5; i++) await aggregate.receive(msg(c, `m${i}`));
    await sleep(250); // shorter than the 400 ms silence window
    expect(engine.inputs).toEqual(['m1\nm2\nm3\nm4\nm5']);
  });
});

describe('LangGraph engine on the Postgres checkpointer', () => {
  const pool = new pg.Pool({ connectionString: DATABASE_URL });
  afterAll(() => pool.end());

  it('keeps the conversation across a restart (new engine instance, same database)', async () => {
    await pool.query('create schema if not exists langgraph');
    const deps = {
      hospitalApi: { getMainMenu: async () => [{ title: 'Prueba', order: 1, keyword: 'COTIZACIONES' }] },
      classify: async () => ({ label: 'SALUDO', confidence: 1 }),
    };
    const registry = new WorkflowRegistry();
    registry.register('sample', new StateGraph(SantiState)
      .addNode('startQuestion', (state) => state.workflowData?.step === 'awaiting'
        ? { outbox: [{ kind: 'text' as const, text: `answer: ${state.input}` }], workflowData: { step: '' }, activeWorkflowId: santiGreeter.id }
        : { outbox: [{ kind: 'text' as const, text: 'question' }], workflowData: { step: 'awaiting' } })
      .addEdge(START, 'startQuestion').addEdge('startQuestion', END).compile());
    const definition = { ...santiGreeter, options: { ...santiGreeter.options, COTIZACIONES: { workflow: 'sample' } } };
    const saverA = new PostgresSaver(pool, undefined, { schema: 'langgraph' });
    await saverA.setup();
    const c = conv();

    const before = new LangGraphEngine(buildSantiGraph(deps, saverA, registry, definition));
    expect((await before.turn(c, 'hola')).replies.at(-1)?.kind).toBe('menu');
    const selected = await before.turn(c, 'item:COTIZACIONES');
    expect(selected.handoff).toBeNull();
    expect(selected.replies).toEqual([{ kind: 'text', text: 'question' }]);

    // "Restart": a fresh graph and checkpointer, only the database is shared.
    const saverB = new PostgresSaver(pool, undefined, { schema: 'langgraph' });
    const after = new LangGraphEngine(buildSantiGraph(deps, saverB, registry, definition));
    const t2 = await after.turn(c, 'respuesta');
    expect(t2.replies).toEqual([{ kind: 'text', text: 'answer: respuesta' }]);
    expect(t2.handoff).toBeNull();
    expect((await after.turn(c, 'hola')).replies.map((r) => r.kind)).toEqual(['text', 'menu']);
  });
});
