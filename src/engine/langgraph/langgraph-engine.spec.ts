import { MemorySaver } from '@langchain/langgraph';
import { LangGraphEngine } from './langgraph-engine.js';
import { buildSantiGraph, route } from './santi.graph.js';

describe('route', () => {
  it.each([
    ['Hola', 'mainMenu'],
    ['menú', 'mainMenu'],
    ['1', 'citas'],
    ['Quiero agendar', 'citas'],
    ['agente', 'handoff'],
    ['quiero hablar con una persona', 'handoff'],
    ['¿Cuál es el horario de visitas?', 'llm'],
  ])('%s -> %s', (input, expected) => {
    expect(route(input)).toBe(expected);
  });
});

describe('LangGraphEngine', () => {
  function setup() {
    const questions: string[] = [];
    const graph = buildSantiGraph(
      {
        answer: async (q) => {
          questions.push(q);
          return 'Las visitas son de 10:00 a 18:00.';
        },
      },
      new MemorySaver(),
    );
    return { engine: new LangGraphEngine(graph), questions };
  }

  it('runs a whole conversation on one thread: menu, citas, LLM, handoff, restart', async () => {
    const { engine, questions } = setup();

    const t1 = await engine.turn('chatwoot:1', 'hola');
    expect(t1.replies).toHaveLength(1);
    expect(t1.replies[0]?.kind).toBe('menu');

    const t2 = await engine.turn('chatwoot:1', '1');
    expect(t2.replies).toEqual([
      {
        kind: 'text',
        text: 'Para agendar tu cita, dime la especialidad que necesitas.',
      },
    ]);

    const t3 = await engine.turn('chatwoot:1', '¿horario de visitas?');
    expect(t3.replies).toEqual([
      { kind: 'text', text: 'Las visitas son de 10:00 a 18:00.' },
    ]);
    expect(questions).toEqual(['¿horario de visitas?']);

    const t4 = await engine.turn('chatwoot:1', 'agente');
    expect(t4.handoff).toBe('general');

    // After a handoff the thread has ended; a new message starts over with only fresh replies.
    const t5 = await engine.turn('chatwoot:1', 'hola');
    expect(t5.handoff).toBeNull();
    expect(t5.replies.map((r) => r.kind)).toEqual(['menu']);
  });

  it('keeps conversations isolated', async () => {
    const { engine } = setup();
    await engine.turn('chatwoot:1', 'hola');
    const other = await engine.turn('chatwoot:2', '1');
    expect(other.replies[0]).toMatchObject({ kind: 'text' });
  });

  it('renders the compiled graph as Mermaid', async () => {
    const { engine } = setup();
    const mermaid = await engine.mermaid();
    expect(mermaid).toContain('awaitInput');
    expect(mermaid).toContain('handoff');
  });
});
