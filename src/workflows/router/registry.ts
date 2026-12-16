import type { OutboundMessage } from '../../domain/message.js';

export interface WorkflowState {
  input: string;
  activeWorkflowId: string;
}
export interface WorkflowUpdate {
  activeWorkflowId?: string;
  greeterPhase?: 'firstMessage' | 'menu';
  outbox?: OutboundMessage[];
  handoffRequested?: string | null;
}
export type Workflow = (state: WorkflowState) => Promise<WorkflowUpdate>;

/** A workflow is independently registered; the router never imports its implementation. */
export class WorkflowRegistry {
  private readonly workflows = new Map<string, Workflow>();

  register(id: string, workflow: Workflow): void {
    if (this.workflows.has(id)) throw new Error(`Duplicate workflow: ${id}`);
    this.workflows.set(id, workflow);
  }

  get(id: string): Workflow | undefined { return this.workflows.get(id); }
  ids(): string[] { return [...this.workflows.keys()]; }
}
