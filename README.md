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
- `tests/` — tests for the rules. Run them with `npm test` (Node 22 or newer).

## Licence

Apache-2.0. See [LICENSE](LICENSE).
