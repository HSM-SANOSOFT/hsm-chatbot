import { MemorySaver } from '@langchain/langgraph';
import { LangGraphEngine } from './langgraph-engine.js';
import { buildSantiGraph } from './santi.graph.js';

describe('LangGraphEngine', () => {
  function setup() {
    const graph = buildSantiGraph(
      {
        hospitalApi: { getMainMenu: async () => [{ order: 1, title: 'Cotizaciones', keyword: 'COTIZACIONES' }] },
        classify: async () => ({ label: 'SALUDO', confidence: 1 }),
      },
      new MemorySaver(),
    );
    return { engine: new LangGraphEngine(graph) };
  }

  it('runs menu selection, handoff, and a clean restart on one thread', async () => {
    const { engine } = setup();

    const t1 = await engine.turn('chatwoot:1', 'hola');
    expect(t1.replies.map((r) => r.kind)).toEqual(['text', 'menu']);
    const t2 = await engine.turn('chatwoot:1', 'item:COTIZACIONES');
    expect(t2.handoff).toBe('ventas');

    // After a handoff the thread has ended; a new message starts over with only fresh replies.
    const t5 = await engine.turn('chatwoot:1', 'hola');
    expect(t5.handoff).toBeNull();
    expect(t5.replies.map((r) => r.kind)).toEqual(['text', 'menu']);
  });

  it('keeps conversations isolated', async () => {
    const { engine } = setup();
    await engine.turn('chatwoot:1', 'hola');
    const other = await engine.turn('chatwoot:2', 'hola');
    expect(other.replies.map((r) => r.kind)).toEqual(['text', 'menu']);
  });

  it('renders the compiled graph as Mermaid', async () => {
    const { engine } = setup();
    const mermaid = await engine.mermaid();
    expect(mermaid).toContain('awaitInput');
    expect(mermaid).toContain('router');
    expect(mermaid).toContain('greeter');
  });
});
