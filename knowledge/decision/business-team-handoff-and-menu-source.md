---
type: decision
title: Business-team handoff and main-menu source boundaries
tags: [ports, gateway, chatwoot, fallback, teams]
updated: 2026-12-16
resource: src/ports/index.ts
---

# Business-team handoff and main-menu source boundaries

The workflow asks `HospitalApiPort.getMainMenu()` for the main menu. The HTTP adapter reads `common/chatbotMenus/principal` with a timeout, validates rows (`NOM_COR`, `ORDEN`, `PALABRA`) and maps them to title/order/keyword. The greeter, not the adapter, catches failures or empty results and falls back to the definition's static menu. `GATEWAY_URL` is optional; no hospital host is baked into the source.

A team is a business destination, not a Chatwoot identifier. `TeamHandoffPort` routes symbolic team names to a configured adapter via `TEAM_HANDOFF_ROUTES`; the Chatwoot channel maps team names to numeric ids through `CHATWOOT_TEAM_IDS`, assigns the team first, then opens the conversation. A missing mapping fails before opening. `ChannelPort` remains responsible for sending text and menus. On a failed turn the application restores drained messages and attempts a support-team handoff; soporte is **not** a greeter menu destination. This separation permits another channel or handoff adapter without importing Chatwoot into a workflow.

The business-team choices and provisional category routing follow [the sanitized Botpress source and Raul's decision](../../docs/botpress/greeter-source.md#7-teams-and-handoff-in-this-app-decided-by-raul-2026-12-16). See [configuration](../../src/config/env.ts), [gateway adapter](../../src/adapters/out/hospital/gateway-hospital-api.adapter.ts), and [handoff router](../../src/adapters/out/handoff/team-handoff.router.ts).

Playbook run: `run_ed10b5`. PR: pending creation by the playbook after the record step.
