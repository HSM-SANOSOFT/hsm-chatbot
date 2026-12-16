import { END, START, StateGraph, interrupt, type BaseCheckpointSaver } from '@langchain/langgraph';
import { buildGreeterGraph, type GreeterDeps } from '../greeter/greeter.graph.js';
import type { GreeterDefinition } from '../greeter/definition.js';
import { WorkflowRegistry } from './registry.js';
import { OUTBOX_RESET, RouterState, type SantiStateType } from './state.js';

/** Parent graph owns the interrupt; its checkpoint records one active workflow id. */
export function buildRouterGraph(registry: WorkflowRegistry, greeter: GreeterDefinition, deps: GreeterDeps, checkpointer: BaseCheckpointSaver) {
  if (registry.get(greeter.id)) throw new Error(`Workflow id reserved for greeter: ${greeter.id}`);
  const graph = new StateGraph(RouterState)
    .addNode('awaitInput', () => ({ input: interrupt<{ waitingFor: 'input' }, string>({ waitingFor: 'input' }), outbox: OUTBOX_RESET, handoffRequested: null, ended: false }))
    .addNode('router', (state: SantiStateType) => {
      if (registry.get(state.activeWorkflowId)) return { lastWorkflowId: state.activeWorkflowId };
      if (state.activeWorkflowId !== greeter.id || state.lastWorkflowId !== greeter.id)
         return { activeWorkflowId: greeter.id, lastWorkflowId: greeter.id, greeterPhase: 'firstMessage' as const };
      return {};
    })
    .addNode(greeter.id, buildGreeterGraph(greeter, deps))
    .addEdge(START, 'router')
    .addEdge('awaitInput', 'router');

  for (const id of registry.ids()) {
    const workflow = registry.get(id)!;
    graph.addNode(id, workflow);
  }
  graph.addConditionalEdges('router', (state: SantiStateType) => state.activeWorkflowId);
  graph.addConditionalEdges(greeter.id, (state: SantiStateType) => {
    if (state.ended || state.handoffRequested) return END;
    return registry.get(state.activeWorkflowId) ? state.activeWorkflowId : 'awaitInput';
  }, [...registry.ids(), 'awaitInput', END]);
  for (const id of registry.ids()) {
    graph.addConditionalEdges(id, (state: SantiStateType) => state.ended || state.handoffRequested ? END : 'awaitInput', ['awaitInput', END]);
  }
  return Object.assign(graph.compile({ checkpointer }), { greeterId: greeter.id });
}
