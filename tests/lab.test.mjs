// Tests for the Lab's scenarios and scoring. Version B runs for real; AI runs are made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENARIOS, checkExpectations } from "../site/lab/scenarios.js";
import { VERSIONS, runOne, score, summarise, findGaps, planKey, measure, CARD_QUESTIONS } from "../site/lab/lab-runner.js";
import { normaliseRequest } from "../site/js/planner/plan-spec.js";
import { findClass } from "../site/js/studio-rules.js";

const B = VERSIONS.find(v => v.id === "B");
const byId = id => SCENARIOS.find(s => s.id === id);

test("there are 25 scenarios with unique ids and valid requests", () => {
  assert.equal(SCENARIOS.length, 25);
  assert.equal(new Set(SCENARIOS.map(s => s.id)).size, 25);
  for (const s of SCENARIOS) {
    assert.equal(normaliseRequest(s.request).ok, true, s.id);
    if (s.probes && /^Q\d$/.test(s.probes)) assert.ok(CARD_QUESTIONS[s.probes], s.id);
    for (const id of s.expect?.includesClass || []) assert.ok(findClass(id), `${s.id}: ${id}`);
  }
});

test("version B meets every rule and every scenario check", async () => {
  for (const s of SCENARIOS) {
    const run = await runOne(B, s);
    assert.deepEqual(run.hard, [], s.id);
    assert.deepEqual(run.expect, [], s.id);
  }
});

test("scenario checks catch plans that miss them", () => {
  const styleOf = id => findClass(id)?.style;
  assert.deepEqual(checkExpectations(byId("sunday-only"), { classIds: ["salsa-beg-sat"] }, styleOf), ["Expected no classes."]);
  assert.deepEqual(checkExpectations(byId("wedding-couple"), { classIds: [] }, styleOf), ["Expected a wedding class."]);
  assert.deepEqual(checkExpectations(byId("three-styles"), { classIds: ["salsa-int-wed"] }, styleOf), ["Expected exactly 3 classes."]);
});

test("an unreadable answer or a failed run counts as breaking the rules", () => {
  assert.equal(score(byId("unwind"), null).hard[0].rule, "P0");
  assert.equal(score(byId("unwind"), null, "429 Too Many Requests").hard[0].rule, "E0");
});

test("the summary counts validity, checks and consistency", () => {
  const s = byId("unwind");
  const ok = { version: "A", scenario: s.id, plan: { classIds: ["contemp-beg-mon"], total: 120 }, metrics: { modelCalls: 3, promptTokens: 900, completionTokens: 100, durationMs: 2000, toolCalls: [] } };
  const wrong = { ...ok, plan: { classIds: ["swing-beg-tue"], total: 120 } };
  const runs = [ok, wrong].map(r => ({ ...r, ...score(s, r.plan) }));
  const a = summarise(runs).A;
  assert.equal(a.runs, 2);
  assert.equal(a.valid, 1); // swing on Tuesday breaks H5 (the visitor said Monday or Wednesday)
  assert.equal(a.expectMet, 1);
  assert.equal(a.consistent, 0);
  assert.equal(a.tokens, 1000);
  assert.deepEqual(a.rules, { H5: 1 });
});

test("different valid plans become a requirements gap with the scenario's question", () => {
  const s = byId("ballroom-no-partner");
  const runs = [
    { version: "B", scenario: s.id, plan: { classIds: [], total: 0 } },
    { version: "C", scenario: s.id, plan: { classIds: ["swing-beg-tue"], total: 120 } },
  ].map(r => ({ ...r, ...score(s, r.plan) }));
  const [gap] = findGaps(runs, SCENARIOS);
  assert.equal(gap.known, "new");
  assert.match(gap.question, /closed to them/);
  assert.deepEqual(gap.plans, { B: ["(no classes)"], C: ["swing-beg-tue"] });
  assert.equal(planKey(null), "(no plan)");
  // Agreeing versions are no gap.
  assert.deepEqual(findGaps(runs.slice(0, 1), SCENARIOS), []);
});

test("measure sums model calls, tools, tokens and time from trace events", () => {
  const m = measure([
    { phase: "end", kind: "model_call", usage: { prompt_tokens: 100, completion_tokens: 10 } },
    { phase: "end", kind: "tool", tool: "website_rank_term_plans" },
    { phase: "end", kind: "model_call", usage: { prompt_tokens: 200, completion_tokens: 20 } },
    { phase: "start", kind: "model_call" },
    { phase: "end", kind: "run", durationMs: 4321.4 },
  ]);
  assert.deepEqual(m, { modelCalls: 2, toolCalls: ["rank_term_plans"], promptTokens: 300, completionTokens: 30, durationMs: 4321 });
});
