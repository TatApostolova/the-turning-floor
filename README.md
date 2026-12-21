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

## Plan my term (proposed feature)

The capability card, [docs/capability-card-plan-my-term.md](docs/capability-card-plan-my-term.md),
defines the feature's inputs, output and rules. It is built three ways, all with the same
input and output:

- **B, code:** `site/js/planner/coded-planner.js`. No AI and no key.
- **A, agent:** `site/lab/planner-agent/`, an agent network with the studio's read tools.
- **C, hybrid:** `site/lab/planner-hybrid/`. The AI weighs the goal; code
  (`rank_term_plans` in `site/js/planner/planner-actions.js`) finds the plans that meet
  every rule.

`site/js/planner/plan-spec.js` checks any plan against the card's hard rules. Each planner
folder has its own manifest, so the studio assistant does not see these tools. Rebuild a
planner network with `build_network.mjs <folder>/<name>.hocon --runtime site/runtime
--manifest <folder>/agent-manifest.json`.

## The Lab

`site/lab/index.html` runs 25 visitor scenarios (`site/lab/scenarios.js`) through all
three versions and scores every plan with code (`site/lab/lab-runner.js`), never an AI
judge: the card's hard rules, each scenario's own checks, whether repeats agree, and
model calls, tokens and time from the runtime's trace. Where versions give different
valid plans, the page lists a requirements gap with the question it raises.

Version B runs as the page loads. A and C use the AI provider set up in the studio
assistant's settings. To publish a recorded run, download the results from the Lab and
save them as `site/lab/results/recorded-run.json`; the page re-scores them on load.

## Deploy

The site is static: `site/` is the whole website, and `vercel.json` sets Vercel to serve
it as is, with no build step. The config also sends the headers the Open Agentic Web needs:

- `Access-Control-Allow-Origin: *` on the public discovery files only (each
  `agent-manifest.json`, network file, `links.json`, `agent-mcp.json` and `.well-known`
  file, for the studio and both Lab planners), so other agent sites and tools can read them;
- a locked-down `Content-Security-Policy` on `runtime/sandbox-worker.js`;
- nothing that blocks framing, because other sites load `bridge/action-bridge.html` in a
  hidden frame.

To deploy from this folder with the Vercel CLI:

```shell
npx vercel login
npx vercel --prod
```

Accept the defaults when it asks to set up the project. Or push the repository to
GitHub and import it at vercel.com: the settings come from `vercel.json`.

Then check the live site with the conformance checker, from the agentic-web repository:

```shell
node conformance/check_site.mjs https://<your-site>.vercel.app/
```

The visitor's AI key is kept in their own browser for the site's address, so it has to be
set up again on the live site.

## Licence

Apache-2.0. See [LICENSE](LICENSE).
