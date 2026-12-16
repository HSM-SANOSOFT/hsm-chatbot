---
type: component
title: Conversation workflow router
tags: [workflows, langgraph, checkpoint, routing]
updated: 2026-12-16
resource: src/workflows/router/
---

# Conversation workflow router

The parent LangGraph graph in `src/workflows/router/` stores `activeWorkflowId` in conversation state and invokes independently registered, compiled workflow subgraphs. It uses the definition's greeter id (not a hard-coded graph node name), rejects a registry entry with that reserved id and routes unknown ids back to the greeter. `awaitInput` pauses between turns; a greeter selection starts the chosen workflow **in the same turn**, so its first question is not delayed until the next patient message. When a workflow resets its active id to the greeter, the next turn returns there.

The parent owns the checkpoint and interrupt. Shared state includes the current input, menu items/page, greeter phase, workflow data, outbox and handoff request. The parent outbox replaces a subgraph's complete outbox instead of concatenating it twice. `LangGraphEngine` uses one thread per conversation; a new engine using the same Postgres checkpoint resumes an in-progress workflow. After handoff or exit, a later input starts a fresh greeter turn.

Register later workflows in `src/workflows/<id>/` and wire them into the registry; point a definition option at the id. Add focused graph/route tests beside the workflow/router, and cover engine checkpoint behavior in `src/engine/langgraph/langgraph-engine.spec.ts` or integration tests. See [greeter](../feature/santi-greeter.md) and [router tests](../../src/workflows/router/router.graph.spec.ts).

Playbook run: `run_ed10b5`. PR: pending creation by the playbook after the record step.
