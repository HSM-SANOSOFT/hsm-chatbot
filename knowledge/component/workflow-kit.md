---
type: component
title: Shared conversational workflow kit
tags: [workflows, menu, validation, classification, handoff]
updated: 2026-12-16
resource: src/workflows/_kit/
---

# Shared conversational workflow kit

`src/workflows/_kit/` supplies channel-independent helpers to future LangGraph workflows:

- `askMenu` renders a single-choice menu with no more than ten rows per page. The order is menu items, Asesor, Anterior/Siguiente when applicable, then Salir. It resolves the selected visible item by keyword or title, including numbered titles, and returns the current page for checkpointing.
- `ask` validates one answer with a Zod schema and returns the parsed value or a bounded retry count; the caller owns the question text and persists the count between turns.
- `classify` accepts an injected classifier, fixed allowed labels and a confidence threshold. Invalid labels, insufficient confidence or classifier failure return `unknown` so the menu remains available.
- `handoff` builds a graph-state update with the outgoing text and symbolic business-team name; the application sends the message and invokes the team-handoff port after the graph turn.

These are pure or injected helpers, not channel adapters. Keep their state in the workflow/checkpoint rather than hiding it in a shared mutable helper. See [router](workflow-router.md), [greeter](../feature/santi-greeter.md), and [source behavior](../../docs/botpress/greeter-source.md).

Playbook run: `run_ed10b5`. PR: pending creation by the playbook after the record step.
