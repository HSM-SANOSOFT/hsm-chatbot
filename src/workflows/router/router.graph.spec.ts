import { END, MemorySaver, START, StateGraph } from '@langchain/langgraph';
import { LangGraphEngine } from '../../engine/langgraph/langgraph-engine.js';
import { buildSantiGraph } from '../../engine/langgraph/santi.graph.js';
import { santiGreeter } from '../greeter/santi.definition.js';
import { WorkflowRegistry } from './registry.js';
import { SantiState } from './state.js';

const dependencies = { hospitalApi: { getMainMenu: async () => santiGreeter.menu.fallback }, classify: async () => ({ label: 'SALUDO', confidence: 1 }) };
const sampleGraph = (greeterId = 'greeter') => new StateGraph(SantiState)
  .addNode('sampleEntry', (state) => state.workflowData?.step === 'awaiting'
    ? { outbox: [{ kind: 'text' as const, text: `answer: ${state.input}` }], activeWorkflowId: greeterId, workflowData: { step: '' } }
    : { outbox: [{ kind: 'text' as const, text: 'question' }], workflowData: { step: 'awaiting' } })
  .addEdge(START, 'sampleEntry').addEdge('sampleEntry', END).compile();

describe('workflow router', () => {
  it('retains the active workflow across turns then returns to the greeter on exit', async () => {
    const registry = new WorkflowRegistry();
    registry.register('sample', sampleGraph());
    const definition = { ...santiGreeter, options: { ...santiGreeter.options, COTIZACIONES: { workflow: 'sample' } } };
    const bot = new LangGraphEngine(buildSantiGraph(dependencies, new MemorySaver(), registry, definition));
    await bot.turn('one', 'hola');
    expect((await bot.turn('one', 'item:COTIZACIONES')).replies).toEqual([{ kind: 'text', text: 'question' }]);
    expect((await bot.turn('one', 'primero')).replies).toEqual([{ kind: 'text', text: 'answer: primero' }]);
    expect((await bot.turn('one', 'hola')).replies.map((r) => r.kind)).toEqual(['text', 'menu']);
    expect((await bot.turn('another', 'hola')).replies.map((r) => r.kind)).toEqual(['text', 'menu']);
  });

  it('falls back from unknown workflow ids without replaying old replies', async () => {
    const bot = new LangGraphEngine(buildSantiGraph(dependencies, new MemorySaver()));
    await bot.turn('one', 'hola');
    await bot.graph.updateState({ configurable: { thread_id: 'one' } }, { activeWorkflowId: 'not-registered' });
    const result = await bot.turn('one', 'hola');
    expect(result.replies.map((r) => r.kind)).toEqual(['text', 'menu']);
    expect(result.handoff).toBeNull();
  });

  it('asks the registered workflow question on menu selection and consumes only the next message as its answer', async () => {
    const registry = new WorkflowRegistry();
    registry.register('sample', sampleGraph());
    const definition = { ...santiGreeter, options: { ...santiGreeter.options, COTIZACIONES: { workflow: 'sample' } } };
    const bot = new LangGraphEngine(buildSantiGraph(dependencies, new MemorySaver(), registry, definition));
    await bot.turn('one', 'hola');
    const selected = await bot.turn('one', 'item:COTIZACIONES');
    expect(selected.handoff).toBeNull();
    expect(selected.replies).toEqual([{ kind: 'text', text: 'question' }]);
    expect((await bot.turn('one', 'answered')).replies).toEqual([{ kind: 'text', text: 'answer: answered' }]);
    expect((await bot.turn('one', 'hola')).replies.map((r) => r.kind)).toEqual(['text', 'menu']);
  });

  it('asks the registered workflow question on confident first-message classification, without a menu', async () => {
    const registry = new WorkflowRegistry();
    registry.register('sample', sampleGraph());
    const definition = { ...santiGreeter, options: { ...santiGreeter.options, COTIZACIONES: { workflow: 'sample' } } };
    const bot = new LangGraphEngine(buildSantiGraph({ ...dependencies, classify: async () => ({ label: 'COTIZACIONES', confidence: 1 }) }, new MemorySaver(), registry, definition));
    const first = await bot.turn('one', 'cotización');
    expect(first.replies).toEqual([
      { kind: 'text', text: definition.greeting },
      { kind: 'text', text: 'question' },
    ]);
    expect((await bot.turn('one', 'answer')).replies).toEqual([{ kind: 'text', text: 'answer: answer' }]);
  });

  it('uses an alternate definition id for first turn, routing, and return from a workflow', async () => {
    const registry = new WorkflowRegistry();
    registry.register('sample', sampleGraph('bienvenida'));
    const definition = { ...santiGreeter, id: 'bienvenida', options: { ...santiGreeter.options, COTIZACIONES: { workflow: 'sample' } } };
    const bot = new LangGraphEngine(buildSantiGraph(dependencies, new MemorySaver(), registry, definition));
    expect((await bot.turn('one', 'hola')).replies.map((r) => r.kind)).toEqual(['text', 'menu']);
    expect((await bot.turn('one', 'item:COTIZACIONES')).replies).toEqual([{ kind: 'text', text: 'question' }]);
    expect((await bot.turn('one', 'answered')).replies).toEqual([{ kind: 'text', text: 'answer: answered' }]);
    expect((await bot.turn('one', 'hola')).replies.map((r) => r.kind)).toEqual(['text', 'menu']);
    expect((await bot.graph.getState({ configurable: { thread_id: 'one' } })).values.activeWorkflowId).toBe('bienvenida');
  });

  it('rejects a registered workflow that collides with the greeter definition id', () => {
    const registry = new WorkflowRegistry();
    registry.register(santiGreeter.id, sampleGraph());
    expect(() => buildSantiGraph(dependencies, new MemorySaver(), registry)).toThrow('Workflow id reserved for greeter');
  });
});
