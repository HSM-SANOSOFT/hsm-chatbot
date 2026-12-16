import { Command } from '@langchain/langgraph';
import type { TurnResult } from '../../domain/message.js';
import type { ConversationEnginePort } from '../../ports/index.js';
import { OUTBOX_RESET, type SantiGraph } from './santi.graph.js';

/**
 * ConversationEnginePort on top of LangGraph.
 * One LangGraph thread per conversation (thread_id = conversationId).
 * A paused thread (waiting in awaitInput) is resumed with the new input;
 * a new or finished thread (e.g. after a handoff) starts from START.
 */
export class LangGraphEngine implements ConversationEnginePort {
  constructor(readonly graph: SantiGraph) {}

  async turn(conversationId: string, input: string): Promise<TurnResult> {
    const config = { configurable: { thread_id: conversationId } };
    const snapshot = await this.graph.getState(config);
    const waiting = snapshot.next.length > 0;

    const state = waiting
      ? await this.graph.invoke(new Command({ resume: input }), config)
      : await this.graph.invoke(
            { input, outbox: OUTBOX_RESET, handoffRequested: null, ended: false, greeterPhase: 'firstMessage', activeWorkflowId: this.graph.greeterId, lastWorkflowId: this.graph.greeterId, workflowData: {} },
          config,
        );

    return {
      replies: state.outbox,
      handoff: state.handoffRequested,
    };
  }

  /** Mermaid source of the compiled graph, for docs and the future admin UI. */
  async mermaid(): Promise<string> {
    return (await this.graph.getGraphAsync()).drawMermaid();
  }
}
