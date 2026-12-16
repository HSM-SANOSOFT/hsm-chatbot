import { CompiledStateGraph } from '@langchain/langgraph';

export type Workflow = CompiledStateGraph<any, any, any>;

/** A workflow is independently registered; the router never imports its implementation. */
export class WorkflowRegistry {
  private readonly workflows = new Map<string, Workflow>();

  register(id: string, workflow: Workflow): void {
    if (!(workflow instanceof CompiledStateGraph)) throw new TypeError('Workflow must be a compiled LangGraph subgraph');
    if (this.workflows.has(id)) throw new Error(`Duplicate workflow: ${id}`);
    this.workflows.set(id, workflow);
  }

  get(id: string): Workflow | undefined { return this.workflows.get(id); }
  ids(): string[] { return [...this.workflows.keys()]; }
}
