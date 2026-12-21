# The Turning Floor

A fictional dance studio website, used to demonstrate **behaviour prototyping** on the
[Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web): test a proposed
feature as an agent before building it, and let evidence decide how much of it should be
AI, deterministic code, or a hybrid.

The Turning Floor is not a real business. All classes, prices, people and policies are invented.

## Status

Work in progress for the Cognizant Open Agentic Web Challenge (deadline 11 January 2027).

## Layout

- `site/` — the static website. `js/studio-data.js` holds the facts, `js/studio-rules.js`
  the business rules as pure functions, `js/trial-book.js` the in-page trial bookings,
  and `js/app.js` draws the page.
- `site/site-actions.js` — the five website actions the assistant can call, wrapping the
  rules above. `site/bridge/bridge-actions.js` shares the four reads with other agent sites.
- `site/turning_floor_studio.hocon` — the agent network (source). The build writes
  `turning_floor_studio.network.json`, `agent-mcp.json`, `.well-known/` and `bridge/`
  files from it; do not edit those by hand.
- `site/runtime/` — the browser runtime, copied unchanged from the
  [agentify-website skill](https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website).
- `tests/` — tests for the rules, the actions and the assistant. Run them with `npm test`
  (Node 22 or newer).

## The assistant

One agent, `studio_assistant`, runs in the visitor's browser on their own AI provider key
(default router: OpenRouter, model `google/gemma-4-31b-it:free`). It can:

| Tool | Effect |
| --- | --- |
| `website_get_studio_info` | read: term, styles, levels, teachers, prices, discounts, policies |
| `website_search_classes` | read: the timetable, filtered |
| `website_check_class_fit` | read: experience, partner and free-place checks for one class |
| `website_quote_term` | read: price several term passes, with discount and clashes |
| `website_book_trial` | irreversible: books a trial class after the visitor confirms |

It does not plan a term or recommend classes: that is the proposed feature the Lab tests.

Rebuild the network after changing the `.hocon` or the manifest:

```shell
node <agentify-website skill>/scripts/build_network.mjs site/turning_floor_studio.hocon --manifest site/agent-manifest.json
```

## Licence

Apache-2.0. See [LICENSE](LICENSE).
