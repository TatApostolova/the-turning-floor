// Checks the two AI versions of "Plan my term" (A agent, C hybrid) with the real runtime
// and a scripted model. No LLM provider is called.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../site/runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../site/runtime/kernel.js";
import { buildToolTable, runAgent } from "../site/runtime/runner.js";
import { TraceBus } from "../site/runtime/trace.js";
import { ScriptedModel } from "./scripted_model.mjs";
import { registerActions, rankTermPlans } from "../site/js/planner/planner-actions.js";
import { normaliseRequest, checkPlan, parsePlan } from "../site/js/planner/plan-spec.js";

const BASE = "http://localhost:8080/lab";
const CALL_BUDGET = 16000;

async function load(folder, name) {
  const read = async file => JSON.parse(await readFile(new URL(`../site/lab/${folder}/${file}`, import.meta.url), "utf8"));
  const config = await read(`${name}.network.json`);
  const manifest = await read("agent-manifest.json");
  const network = new AgentNetwork(config, name);
  const scope = { base: `${BASE}/${folder}`, network: name };
  const reg = new ActionRegistry();
  await registerActions({ register: reg.register.bind(reg, scope) });
  const ctx = model => ({
    network, manifest, actions: reg, baseOrigin: scope.base, displayOrigin: "localhost:8080",
    trace: new TraceBus(), isTop: true, frontMan: network.findFrontMan(), history: [],
    llm: model, confirmWebsiteActions: async () => false,
  });
  return { network, manifest, ctx };
}

const AGENT = await load("planner-agent", "term_planner_agent");
const HYBRID = await load("planner-hybrid", "term_planner_hybrid");

const REQUEST = {
  experience: { salsa: "beginner" },
  availableDays: ["Monday", "Saturday"],
  budget: 250,
  hasPartner: false,
  goal: "Get better at salsa and meet people",
  maxClasses: 2,
};
const message = `Plan my term:\n${JSON.stringify(REQUEST)}`;

for (const [label, planner, expected] of [
  ["A (agent)", AGENT, ["website_get_studio_info", "website_search_classes", "website_check_class_fit", "website_quote_term"]],
  ["C (hybrid)", HYBRID, ["website_rank_term_plans"]],
]) {
  test(`version ${label}: valid network, only its own tools, small calls`, async () => {
    assert.deepEqual(validateNetwork(planner.network).errors, []);
    const tools = await buildToolTable(planner.ctx(null), planner.network.getAgentSpec(planner.network.findFrontMan()), [], null);
    const offered = [...tools.toolByName.keys()].filter(n => n.startsWith("website_")).sort();
    assert.deepEqual(offered, [...expected].sort());
    const model = new ScriptedModel([{ text: "{}" }]);
    await runAgent(planner.ctx(model), planner.network.findFrontMan(), message, null, []);
    const size = JSON.stringify(model.calls[0].messages[0]).length + JSON.stringify(model.calls[0].tools).length;
    assert.ok(size < CALL_BUDGET, `first call sends ${size} characters`);
  });
}

test("rank_term_plans only returns plans that meet every hard rule", () => {
  const request = normaliseRequest(REQUEST).request;
  const result = rankTermPlans({ ...REQUEST, weights: { salsa: 3, swing: 2, contemporary: 1, ballroom: 0, wedding: 0 } });
  assert.equal(result.ok, true);
  assert.ok(result.plans.length > 0);
  for (const plan of result.plans) assert.deepEqual(checkPlan(request, plan), []);
  // The visitor finished salsa beginner, so the best plan moves them up to improvers.
  assert.ok(result.plans[0].classIds.includes("salsa-imp-mon"));
  assert.equal(result.plans[0].classes[0].teacher.length > 0, true);
  const none = rankTermPlans({ ...REQUEST, weights: { salsa: 0, swing: 0, contemporary: 0, ballroom: 0, wedding: 0 } });
  assert.deepEqual(none.plans, []);
  assert.equal(rankTermPlans({ ...REQUEST, budget: -1, weights: {} }).ok, false);
});

test("version C: a scripted run gives a plan the checker accepts", async () => {
  const weights = { salsa: 3, swing: 2, contemporary: 1, ballroom: 0, wedding: 0 };
  const best = rankTermPlans({ ...REQUEST, weights }).plans[0];
  const answer = JSON.stringify({ classIds: best.classIds, total: best.total, reasons: Object.fromEntries(best.classIds.map(id => [id, "Fits."])), notes: [] });
  const model = new ScriptedModel([
    { tool: "website_rank_term_plans", arguments: { ...REQUEST, weights } },
    { text: answer },
  ]);
  const result = await runAgent(HYBRID.ctx(model), HYBRID.network.findFrontMan(), message, null, []);
  const [receipt] = model.toolResults(1);
  assert.equal(receipt.status, "succeeded");
  const plan = parsePlan(result.text);
  assert.deepEqual(checkPlan(normaliseRequest(REQUEST).request, plan), []);
});

test("version A: a scripted run reads, quotes and gives a plan the checker accepts", async () => {
  const ids = ["salsa-imp-mon", "swing-beg-sat"];
  const model = new ScriptedModel([
    { tool: "website_search_classes", arguments: { openOnly: true } },
    { tool: "website_quote_term", arguments: { classIds: ids } },
    { text: "" },
  ]);
  // The last reply uses the quote's real total, as a model would.
  model.steps[2] = { get text() { return JSON.stringify({ classIds: ids, total: model.toolResults(2).at(-1).result.total, reasons: {}, notes: [] }); } };
  const result = await runAgent(AGENT.ctx(model), AGENT.network.findFrontMan(), message, null, []);
  const plan = parsePlan(result.text);
  assert.ok(plan, result.text);
  assert.deepEqual(checkPlan(normaliseRequest(REQUEST).request, plan), []);
});

test("a plan with a wrong total or a class the visitor cannot join is caught", () => {
  const request = normaliseRequest(REQUEST).request;
  assert.deepEqual(checkPlan(request, { classIds: ["salsa-imp-mon"], total: 100 }).map(v => v.rule), ["H10"]);
  assert.ok(checkPlan(request, { classIds: ["salsa-int-wed"], total: 150 }).some(v => v.rule === "H2"));
});
