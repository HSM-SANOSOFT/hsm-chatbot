---
type: feature
title: Definition-driven Santi greeter
tags: [greeter, workflows, botpress, menu]
updated: 2026-12-16
resource: src/workflows/greeter/
---

# Definition-driven Santi greeter

`GreeterDefinition` specifies `id`, greeting, a static menu or gateway menu with fallback, first-message classification, allowed labels and confidence threshold, keyword-to-workflow/handoff options, an advisor action and a closing message. `buildGreeterGraph` compiles this definition into a reusable subgraph. Santi's definition lives in `src/workflows/greeter/santi.definition.ts`; it is configuration, not a one-off router branch.

On the first turn the greeter loads and sorts the menu, sends its greeting, and classifies the initial input when enabled. A confident keyword present in the loaded menu follows its action without showing the menu; ASESOR hands off directly. Otherwise it displays the paginated menu. SALUDO, an unknown category and classifier failures show the menu. Menu selections can hand off, enter a registered workflow, move between pages, or send the closing message for Salir. The fallback menu reproduces the seven entries in the [approved, sanitized source](../../docs/botpress/greeter-source.md), not an assertion that all future categories are visible in the gateway.

Currently no clinical or administrative destination workflows are implemented. Each configured category hands off with the applicable origin text and interim business-team routing from the approved source: cotizaciones/promociones to ventas, quejas to atencion_cliente, other categories and Asesor to general. The source document takes precedence over the initial scope where they differ. Any newly implemented workflow replaces its corresponding handoff action and gets its own adjacent tests.

See [kit](../component/workflow-kit.md), [router](../component/workflow-router.md), and [greeter tests](../../src/workflows/greeter/greeter.graph.spec.ts). Playbook run: `run_ed10b5`. PR: pending creation by the playbook after the record step.
