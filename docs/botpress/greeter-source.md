---
type: reference
title: "Botpress Santi 2.0: greeter source (Main, MenuGeneral, MenuMaker, Agente, Conversation End)"
updated: 2026-12-16
resource: "Botpress Studio export 'Santi 2.0 - 2026 Dec 16.bpz' (bot.json), gateway response captured 2026-12-16"
---
# Greeter source extracted from the Botpress export

Extracted by Claude from the Botpress export for run_ed10b5. Contains no secrets, no patient data, no hosts and no numeric team ids (those come from env). Where this file differs from the run's scope text, this file wins.

## 1. Greeting (flow Main)
Order in Botpress: Envs → Inbox (Facebook/Instagram only) → save the first message (`conversation.mensajesIniciales = event.preview`) → greeting → MenuGeneral.

Greeting text, verbatim:
> ¡Hola! Soy Santi, tu asistente virtual en el Hospital Santamaría, estoy aquí para ayudarte!

## 2. Main menu endpoint (gateway `common/chatbotMenus/principal`)
GET, no body, JSON array. Type in Botpress:
```ts
type CrmChatMenuPrincipalModel = { NOM_COR: string; ORDEN: number; PALABRA: string }
```
Real response captured on 2026-12-16 (verbatim, note the trailing space in "Resultados "):
```json
[{"ORDEN":1,"NOM_COR":"Cotizaciones","PALABRA":"COTIZACIONES"},
 {"ORDEN":2,"NOM_COR":"Citas Medicas","PALABRA":"CITAS MEDICAS"},
 {"ORDEN":3,"NOM_COR":"Recetas","PALABRA":"RECETAS"},
 {"ORDEN":4,"NOM_COR":"Certificados","PALABRA":"CERTIFICADOS"},
 {"ORDEN":5,"NOM_COR":"Resultados ","PALABRA":"RESULTADOS"},
 {"ORDEN":6,"NOM_COR":"Derivaciones","PALABRA":"DERIVACIONES"},
 {"ORDEN":7,"NOM_COR":"Quejas","PALABRA":"QUEJAS"}]
```
- Show `NOM_COR` (trim it), sort by `ORDEN`, route by `PALABRA`.
- The menu can grow: Botpress also routes INFORMACION and PROMOCIONES when they appear.
- Use this exact response as the static fallback and in tests.

## 3. First-message classifier (MenuGeneral, AI classify on `mensajesIniciales`)
Labels, verbatim (the part before ":" is the result):
- COTIZACIONES: si pregunta sobre precios, tarifas, promociones, costos de consultas o procedimientos médicos (ej. cirugías, operaciones, partos, etc.
- CITAS MEDICAS: si quiere agendar, confirmar, cancelar o consultar una cita médica o turno.
- RECETAS: si menciona recetas médicas, necesidad de medicamentos, o quiere que le receten algo.
- CERTIFICADOS: si solicita certificados médicos, justificativos, constancias de atención o de salud.
- RESULTADOS: si pregunta por resultados de exámenes, laboratorio, ecografías, biopsias, o indica que ya fue atendido.
- DERIVACIONES: si necesita ser referido a otro especialista o institución, o menciona derivación médica.
- QUEJAS: si el mensaje incluye quejas, reclamos, mal servicio, insatisfacción o desea reportar un problema.
- ASESOR: si quiere hablar con una persona, pide un número de contacto, asesoría directa o asistencia humana. (Botpress has the typo "siquiere"; fixed here.)
- SALUDO: si el usuario solo saluda o escribe frases como "hola", "buenos días", "buenas tardes", "hola buenas", "saludos", sin especificar una necesidad concreta.

Behaviour: take the word before ":", upper-case it, and look it up in the menu's `PALABRA` list. A match routes directly (menu skipped). SALUDO, no match or a classifier failure shows the menu. ASESOR goes to the human handoff (origin `extra`).

## 4. Paginated menu (flow MenuMaker)
- Prompt: "Selecciona una opción para continuar:" (single-choice list).
- At most 10 rows per page. Row order on a page: the page's items, then "Asesor", then "Anterior" (if shown), then "Siguiente" (if shown), then "Salir" last.
- Items per page = 10 − 2 static rows − the pagination rows shown on that page.
- "Anterior": shown when page > 0; on a sub-menu (not the main menu) also on page 0, where it means "back to the previous menu".
- "Siguiente": shown when there is a later page.
- The selection may come back numbered ("3. Recetas"): strip a leading `^\d+\.\s*` before matching. Match items case-insensitively on the trimmed `NOM_COR`.
- "Asesor" → human handoff with origin `extra`. "Salir" → end the conversation with the closing message (section 6).

## 5. Human handoff (flow Agente)
Message = `textoPorOrigen[origen] + textoEquipo[team] + textoFinal`, then hand the conversation to the team and end the bot conversation.

The table below is how Botpress mapped origins to teams. It is history, not the rule for this app: see section 7 for the mapping Raul decided.

| origen | team (Botpress) |
|---|---|
| cotizacion | ventas |
| citas | soporte |
| usuario | soporte |
| documentos | soporte |
| laboratorio | laboratorio |
| imagenes | imagenes |
| info | general |
| extra | soporte |
| promociones | ventas |
| quejas | quejas |
| redes | general |
| anything else | general |

`textoPorOrigen`, verbatim (each ends with a space):
- citas: "Estás solicitando una cita médica. Recuerda tener a mano tu número de cédula y especificar el área o especialidad de tu interés. "
- usuario: "Has indicado un problema relacionado con tu cuenta. Por favor, indícanos tu nombre completo y número de cédula para validar tu identidad. "
- documentos: "Necesitas ayuda con documentos. Por favor, detalla qué documento deseas consultar, subir o modificar. "
- laboratorio: "Estás consultando sobre exámenes de laboratorio. Si ya tienes un resultado pendiente o agendado, por favor indícalo. "
- imagenes: "Tu solicitud está relacionada con imágenes diagnósticas. Especifica si se trata de una cita, un resultado o una consulta general. "
- info: "Has ingresado al módulo de información general. Este módulo aún está en desarrollo, pero en breve un asesor te asistirá con lo que necesites. "
- extra: "Tu consulta será derivada al equipo correspondiente para una atención personalizada. "
- promociones: "Estás consultando sobre promociones. Cuéntanos cuál promoción te interesa o qué servicio deseas cotizar. "
- general: "Estamos aquí para ayudarte con cualquier duda o requerimiento. En breve un asesor se comunicará contigo. "
- cotizacion: "Solicitaste una cotización. Por favor, proporciona los detalles del servicio que deseas para poder brindarte un estimado. "
- quejas: "Has indicado que deseas presentar una queja o sugerencia. Por favor, proporciona los detalles para que podamos gestionarla adecuadamente. "
- redes, salir: "" (empty)

`textoEquipo`, verbatim:
- general: "Esta conversación será transferida al equipo de información general. Un asesor te ayudará con lo que necesites."
- imagenes: "Te transferiremos al equipo de imágenes, quienes te ayudarán con agendamientos, resultados o consultas."
- laboratorio: "Te pondremos en contacto con el equipo de laboratorio para ayudarte con exámenes, resultados o requerimientos médicos."
- ventas: "Un asesor del equipo de ventas atenderá tu requerimiento y te guiará en el proceso de contratación de servicios."
- soporte: "Te derivaremos al equipo de soporte para ayudarte con tu solicitud técnica, acceso u otras consultas relacionadas."
- quejas: "Un asesor especializado en atención al cliente te atenderá para registrar tu queja o sugerencia."

`textoFinal`, verbatim (leading space): " Para agilizar tu atención, por favor indícanos tu número de cédula y correo electrónico."

Botpress team keys: general, imagenes, laboratorio, ventas, quejas, ce, soporte. In this app the "quejas" team is customer service (`atencion_cliente`), and its text above stays as is.

## 6. Closing message ("Salir", flow Conversation End)
Verbatim:
> Conoce todas las promociones que tenemos para ti aquí: https://hospitalsantamaria.com.ec/promociones/
>
> Agradecemos tu confianza. No olvides guardarnos en tus contactos: +593980892296. Así podremos ayudarte fácilmente cuando lo necesites.

## 7. Teams and handoff in this app (decided by Raul, 2026-12-16)
- A team is a business concept, not a Chatwoot team. The workflows hand off to a team through a port; each team is routed by configuration to an adapter (Chatwoot today, another channel or system later), so different teams can use different adapters. No Chatwoot ids or names in the domain, the workflows or the kit.
- `soporte` is only for workflow errors (a failed API or adapter call): the conversation goes to soporte so a person can continue it. It is never a menu destination.
- `ventas` is sales. `atencion_cliente` is customer service (Botpress "quejas").
- Everything is in development; nothing is launched in parts. Until each workflow exists, the greeter hands off with this origin:

| PALABRA | origen → team |
|---|---|
| COTIZACIONES | cotizacion → ventas |
| PROMOCIONES | promociones → ventas |
| QUEJAS | quejas → atencion_cliente |
| CITAS MEDICAS | citas → general |
| RECETAS, CERTIFICADOS, RESULTADOS, DERIVACIONES | documentos → general |
| INFORMACION | info → general |
| Asesor (menu row or ASESOR from the classifier) | extra → general |
| any workflow error | (text of soporte) → soporte |
