import { MemorySaver } from '@langchain/langgraph';
import { LangGraphEngine } from '../../engine/langgraph/langgraph-engine.js';
import { buildSantiGraph } from '../../engine/langgraph/santi.graph.js';
import { santiGreeter } from './santi.definition.js';

const gateway = { getMainMenu: async () => santiGreeter.menu.fallback };
const engine = (infer: (input: string) => Promise<{ label: string; confidence: number }>, hospitalApi = gateway) =>
  new LangGraphEngine(buildSantiGraph({ hospitalApi, classify: infer }, new MemorySaver()));

describe('Santi greeter', () => {
  it('greets and skips the menu on a confident match', async () => {
    const turn = await engine(async () => ({ label: 'QUEJAS', confidence: 0.9 })).turn('a', 'quiero quejarme');
    expect(turn.handoff).toBe('atencion_cliente');
    expect(turn.replies.map((r) => r.kind)).toEqual(['text', 'text']);
    expect(turn.replies[1]).toEqual({ kind: 'text', text: santiGreeter.options.QUEJAS.text });
  });

  it('shows the menu for SALUDO, unrecognized and low-confidence classification', async () => {
    for (const label of ['SALUDO', 'UNEXPECTED', 'CITAS MEDICAS']) {
      const result = await engine(async () => ({ label, confidence: label === 'CITAS MEDICAS' ? 0.3 : 1 })).turn('a', 'hola');
      expect(result.replies.map((r) => r.kind)).toEqual(['text', 'menu']);
      expect(result.handoff).toBeNull();
    }
  });

  it('does not throw or bypass the menu when classification fails', async () => {
    const result = await engine(async () => { throw new Error('classifier down'); }).turn('a', 'hola');
    expect(result.replies.map((r) => r.kind)).toEqual(['text', 'menu']);
  });

  it('uses the exact fallback on gateway failure and routes by keyword, not title', async () => {
    const result = await engine(async () => ({ label: 'SALUDO', confidence: 1 }), { getMainMenu: async () => { throw new Error('offline'); } }).turn('a', 'hola');
    expect(result.replies[1]).toMatchObject({ kind: 'menu', options: expect.arrayContaining([{ id: 'item:RESULTADOS', title: 'Resultados' }]) });
  });

  it('keeps the gateway menu snapshot when a later selection arrives', async () => {
    let calls = 0;
    const bot = engine(async () => ({ label: 'SALUDO', confidence: 1 }), {
      getMainMenu: async () => {
        calls++;
        return [{ title: 'Consulta especial', order: 1, keyword: 'COTIZACIONES' }];
      },
    });
    await bot.turn('a', 'hola');
    const selected = await bot.turn('a', 'item:COTIZACIONES');
    expect(selected.handoff).toBe('ventas');
    expect(calls).toBe(1);
  });

  it('does not hand off on a forged menu option', async () => {
    const bot = engine(async () => ({ label: 'SALUDO', confidence: 1 }));
    await bot.turn('a', 'hola');
    const result = await bot.turn('a', 'item:NOT_IN_MENU');
    expect(result.handoff).toBeNull();
    expect(result.replies.map((r) => r.kind)).toEqual(['menu']);
  });

  it.each([
    ['COTIZACIONES', 'ventas'], ['CITAS MEDICAS', 'general'], ['RECETAS', 'general'],
    ['CERTIFICADOS', 'general'], ['RESULTADOS', 'general'], ['DERIVACIONES', 'general'],
    ['INFORMACION', 'general'], ['PROMOCIONES', 'ventas'], ['QUEJAS', 'atencion_cliente'],
    ['ASESOR', 'general'],
  ])('%s hands off to %s with its defined origin text', async (keyword, team) => {
    const result = await engine(async () => ({ label: keyword, confidence: 1 }), {
      getMainMenu: async () => [...santiGreeter.menu.fallback, { title: keyword, order: 10, keyword }],
    }).turn('a', 'solicitud');
    expect(result.handoff).toBe(team);
    expect(result.replies[1]).toEqual({ kind: 'text', text: keyword === 'ASESOR' ? santiGreeter.advisor.text : (santiGreeter.options as Record<string, { text: string }>)[keyword]!.text });
  });

  it('ends with the exact closing message and starts a new greeter after exit', async () => {
    const bot = engine(async () => ({ label: 'SALUDO', confidence: 1 }));
    await bot.turn('a', 'hola');
    const end = await bot.turn('a', 'salir');
    expect(end.replies).toEqual([{ kind: 'text', text: santiGreeter.closing }]);
    expect(end.handoff).toBeNull();
    expect((await bot.turn('a', 'hola')).replies.map((x) => x.kind)).toEqual(['text', 'menu']);
  });
});
