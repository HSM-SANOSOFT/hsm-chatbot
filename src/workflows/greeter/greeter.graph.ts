import { END, START, StateGraph } from '@langchain/langgraph';
import type { HospitalApiPort } from '../../ports/index.js';
import { askMenu } from '../_kit/ask-menu.js';
import { classify } from '../_kit/classify.js';
import { handoff } from '../_kit/handoff.js';
import { SantiState, type SantiStateType } from '../router/state.js';
import type { GreeterAction, GreeterDefinition } from './definition.js';

export interface GreeterDeps {
  hospitalApi: HospitalApiPort;
  classify: (input: string, labels: readonly string[]) => Promise<{ label: string; confidence: number }>;
}

/** Each greeter is a separately compiled, reusable LangGraph subgraph. */
export function buildGreeterGraph(definition: GreeterDefinition, deps: GreeterDeps) {
  const action = (selected: GreeterAction) => 'handoff' in selected
    ? { ...handoff(selected.handoff, selected.text), greeterPhase: 'firstMessage' as const, ended: true }
    : { activeWorkflowId: selected.workflow, greeterPhase: 'firstMessage' as const };

  const menu = async () => {
    let items = definition.menu.source === 'static' ? definition.menu.items : definition.menu.fallback;
    if (definition.menu.source === 'gateway') {
      try {
        const received = await deps.hospitalApi.getMainMenu();
        if (received.length > 0) items = received;
      } catch { /* Definition fallback, including missing gateway configuration. */ }
    }
    return items.map((item) => ({ ...item, title: item.title.trim() }))
      .filter((item) => item.title && item.keyword && Number.isFinite(item.order))
      .sort((a, b) => a.order - b.order);
  };

  const greeterTurn = async (state: SantiStateType) => {
    if (state.greeterPhase === 'firstMessage') {
      const items = await menu();
      const greeting = { kind: 'text' as const, text: definition.greeting };
      const inferred = definition.classifyFirstMessage
        ? await classify(state.input, definition.classificationLabels, deps.classify, definition.threshold)
        : 'unknown';
      if (inferred === 'ASESOR') return { ...action(definition.advisor), outbox: [greeting, { kind: 'text' as const, text: definition.advisor.text }], menuItems: items };
      if (items.some((item) => item.keyword === inferred) && definition.options[inferred]) {
        const selected = definition.options[inferred];
        if (selected && 'handoff' in selected)
          return { ...action(selected), outbox: [greeting, { kind: 'text' as const, text: selected.text }], menuItems: items };
        if (selected) return { ...action(selected), outbox: [greeting], menuItems: items };
      }
      return { greeterPhase: 'menu' as const, menuItems: items, menuPage: 0, outbox: [greeting, askMenu(items, 0).menu] };
    }

    const selected = askMenu(state.menuItems, state.menuPage, state.input);
    if (selected.choice === 'salir') return { ended: true, greeterPhase: 'firstMessage' as const, outbox: [{ kind: 'text' as const, text: definition.closing }] };
    if (selected.choice === 'asesor') return action(definition.advisor);
    if (selected.choice && definition.options[selected.choice]) return action(definition.options[selected.choice]);
    return { menuPage: selected.page, outbox: [selected.menu] };
  };

  return new StateGraph(SantiState).addNode('greeterTurn', greeterTurn)
    .addEdge(START, 'greeterTurn').addEdge('greeterTurn', END).compile();
}
