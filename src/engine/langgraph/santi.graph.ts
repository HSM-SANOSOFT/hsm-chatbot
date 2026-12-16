import type { BaseCheckpointSaver } from '@langchain/langgraph';
import type { GreeterDeps } from '../../workflows/greeter/greeter.graph.js';
import type { GreeterDefinition } from '../../workflows/greeter/definition.js';
import { santiGreeter } from '../../workflows/greeter/santi.definition.js';
import { WorkflowRegistry } from '../../workflows/router/registry.js';
import { buildRouterGraph } from '../../workflows/router/router.graph.js';
export { OUTBOX_RESET } from '../../workflows/router/state.js';

export type SantiDeps = GreeterDeps;
export function buildSantiGraph(deps: SantiDeps, checkpointer: BaseCheckpointSaver, registry = new WorkflowRegistry(), greeter: GreeterDefinition = santiGreeter) {
  return buildRouterGraph(registry, greeter, deps, checkpointer);
}
export type SantiGraph = ReturnType<typeof buildSantiGraph>;
