import {
  Annotation,
  END,
  START,
  StateGraph,
  interrupt,
  type BaseCheckpointSaver,
} from '@langchain/langgraph';
import type { MenuOption, OutboundMessage } from '../../domain/message.js';

/**
 * Update that clears the per-turn outbox (see the reducer below).
 * A plain object, not a Symbol, because checkpoint writes are serialised to Postgres.
 */
export const OUTBOX_RESET = { reset: true } as const;
type OutboxUpdate = OutboundMessage[] | typeof OUTBOX_RESET;

export const SantiState = Annotation.Root({
  /** Latest person input (aggregated messages joined by newlines). */
  input: Annotation<string>(),
  /** Replies produced in the current turn only. */
  outbox: Annotation<OutboundMessage[], OutboxUpdate>({
    reducer: (prev, next) => (Array.isArray(next) ? prev.concat(next) : []),
    default: () => [],
  }),
  handoffRequested: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),
});

export type SantiStateType = typeof SantiState.State;

/** Things the graph needs from outside. Injected so tests run without an LLM. */
export interface SantiDeps {
  /** Free-text answer (LLM). Must not throw; return a fallback instead. */
  answer(question: string): Promise<string>;
}

// TODO: load from Postgres content (marketing admin) / hsm-be-core-common chatbotMenus/principal.
export const MAIN_MENU: MenuOption[] = [
  { id: 'citas', title: 'Agendar una cita' },
  { id: 'info', title: 'Información del hospital' },
  { id: 'agente', title: 'Hablar con una persona' },
];

const MAIN_MENU_TEXT =
  'Hola, soy Santi, el asistente del Hospital Santamaría. ¿En qué te ayudo?';

type Route = 'mainMenu' | 'citas' | 'handoff' | 'llm';

/** Deterministic routing first; anything unrecognised goes to the LLM. */
export function route(input: string): Route {
  const t = input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
  if (/^(hola|buenas|menu|inicio|0)\b/.test(t) || t === '') return 'mainMenu';
  if (/^1\b/.test(t) || /\b(citas?|agendar)\b/.test(t)) return 'citas';
  if (
    /^(3|agente|asesor|humano|persona)\b/.test(t) ||
    /hablar con (una persona|un agente|alguien)/.test(t)
  )
    return 'handoff';
  return 'llm';
}

export function buildSantiGraph(
  deps: SantiDeps,
  checkpointer: BaseCheckpointSaver,
) {
  const graph = new StateGraph(SantiState)
    // Waits for the next person message. On resume, interrupt() returns that message.
    .addNode('awaitInput', () => {
      const input = interrupt<{ waitingFor: 'input' }, string>({
        waitingFor: 'input',
      });
      return { input, outbox: OUTBOX_RESET, handoffRequested: false };
    })
    .addNode('mainMenu', () => ({
      outbox: [
        { kind: 'menu', text: MAIN_MENU_TEXT, options: MAIN_MENU },
      ] satisfies OutboundMessage[],
    }))
    // TODO: real flow through HospitalApiPort (specialities, doctors, slots).
    .addNode('citas', () => ({
      outbox: [
        {
          kind: 'text',
          text: 'Para agendar tu cita, dime la especialidad que necesitas.',
        },
      ] satisfies OutboundMessage[],
    }))
    .addNode('llm', async (state: SantiStateType) => ({
      outbox: [
        { kind: 'text', text: await deps.answer(state.input) },
      ] satisfies OutboundMessage[],
    }))
    .addNode('handoff', () => ({
      outbox: [
        {
          kind: 'text',
          text: 'Te comunico con una persona de nuestro equipo. En breve te atienden.',
        },
      ] satisfies OutboundMessage[],
      handoffRequested: true,
    }))
    .addConditionalEdges(START, (s: SantiStateType) => route(s.input), [
      'mainMenu',
      'citas',
      'handoff',
      'llm',
    ])
    .addConditionalEdges('awaitInput', (s: SantiStateType) => route(s.input), [
      'mainMenu',
      'citas',
      'handoff',
      'llm',
    ])
    .addEdge('mainMenu', 'awaitInput')
    .addEdge('citas', 'awaitInput')
    .addEdge('llm', 'awaitInput')
    .addEdge('handoff', END);

  return graph.compile({ checkpointer });
}

export type SantiGraph = ReturnType<typeof buildSantiGraph>;
