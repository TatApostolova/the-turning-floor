// Runs the Lab's scenarios through the three versions of "Plan my term" and scores them.
//
// Scoring is code only, never an AI judge:
// - hard: the capability card's hard rules (checkPlan), plus "P0" when an AI answer holds
//   no readable plan, or "E0" when the run failed.
// - expect: the scenario's own expectations (checkExpectations).
// - consistency: whether repeated runs of one version give the same classes.
// - cost: model calls, tool calls, tokens and time, from the runtime's trace.
// Where versions give different valid plans, the scenario becomes a requirements gap.
import { findClass } from "../js/studio-rules.js";
import { normaliseRequest, checkPlan, parsePlan } from "../js/planner/plan-spec.js";
import { planTermCoded } from "../js/planner/coded-planner.js";
import { checkExpectations } from "./scenarios.js";

/** The three versions, in the order the Lab shows them. */
export const VERSIONS = [
  { id: "B", name: "Code", folder: null, needsKey: false, blurb: "Rules and a keyword table. No AI." },
  { id: "A", name: "Agent", folder: "planner-agent", needsKey: true, blurb: "The AI plans everything with the studio's read tools." },
  { id: "C", name: "Hybrid", folder: "planner-hybrid", needsKey: true, blurb: "The AI weighs the goal; code finds valid plans; the AI explains." },
];

/** The open questions already on the capability card. */
export const CARD_QUESTIONS = {
  Q1: "Are back-to-back classes acceptable, or does the visitor need a break?",
  Q2: "If the goal is a wedding first dance but the visitor has no partner, should the plan be empty, or offer solo preparation?",
  Q3: "Should a plan include a full class, with a note to join its waiting list?",
  Q4: "Can an experienced dancer choose to repeat a lower level?",
};

/** The message an AI version receives for a scenario. */
export function planMessage(request) {
  return `Plan my term for this visitor:\n${JSON.stringify(request)}`;
}

/** Sums one run's trace events: model calls, tools, tokens and time. */
export function measure(events) {
  const ended = events.filter(e => e.phase === "end");
  const models = ended.filter(e => e.kind === "model_call");
  const tools = ended.filter(e => e.kind === "tool");
  let promptTokens = 0;
  let completionTokens = 0;
  for (const m of models) {
    promptTokens += m.usage?.prompt_tokens || 0;
    completionTokens += m.usage?.completion_tokens || 0;
  }
  const run = ended.find(e => e.kind === "run");
  return {
    modelCalls: models.length,
    toolCalls: tools.map(t => String(t.tool || t.name || "").replace(/^website_/, "")),
    promptTokens,
    completionTokens,
    durationMs: Math.round(run?.durationMs || 0),
  };
}

/** Scores one plan for a scenario. */
export function score(scenario, plan, error = null) {
  const request = normaliseRequest(scenario.request).request;
  if (error) return { hard: [{ rule: "E0", message: error }], expect: [] };
  if (!plan) return { hard: [{ rule: "P0", message: "The answer held no readable plan." }], expect: [] };
  return {
    hard: checkPlan(request, plan),
    expect: checkExpectations(scenario, plan, id => findClass(id)?.style),
  };
}

/**
 * Runs one version on one scenario.
 *
 * :param version: An entry of VERSIONS.
 * :param scenario: An entry of SCENARIOS.
 * :param engine: For A and C, a loaded runtime Engine for that version's folder.
 * :return: {version, scenario, plan, answer, error, metrics, hard, expect}.
 */
export async function runOne(version, scenario, engine = null) {
  let plan = null;
  let answer = "";
  let error = null;
  let metrics = { modelCalls: 0, toolCalls: [], promptTokens: 0, completionTokens: 0, durationMs: 0 };
  if (version.id === "B") {
    const started = performance.now();
    const result = planTermCoded(scenario.request);
    metrics.durationMs = Math.round((performance.now() - started) * 10) / 10;
    if (result.ok) plan = result.plan; else error = result.reason;
  } else {
    engine.resetHistory();
    const from = engine.trace.events.length;
    try {
      const result = await engine.runTurn(planMessage(scenario.request));
      answer = String(result.text || "");
      plan = parsePlan(answer);
    } catch (err) {
      error = String(err?.message || err);
    }
    metrics = measure(engine.trace.events.slice(from));
  }
  return { version: version.id, scenario: scenario.id, plan, answer, error, metrics, ...score(scenario, plan, error) };
}

/** The classes of a plan as one comparable key, such as "salsa-imp-mon+swing-beg-sat". */
export function planKey(plan) {
  return plan ? [...plan.classIds].sort().join("+") || "(no classes)" : "(no plan)";
}

/** Whether a run gave a plan that meets every hard rule. */
export function isValid(run) {
  return run.hard.length === 0;
}

/**
 * Per-version totals across all runs.
 *
 * :param runs: Results of runOne.
 * :return: {versionId: {runs, valid, expectMet, consistent, scenarios, modelCalls, tokens, ms, rules}}.
 */
export function summarise(runs) {
  const out = {};
  for (const version of VERSIONS) {
    const mine = runs.filter(r => r.version === version.id);
    if (!mine.length) continue;
    const byScenario = groupBy(mine, r => r.scenario);
    const repeated = Object.values(byScenario).filter(list => list.length > 1);
    const rules = {};
    for (const r of mine) for (const v of r.hard) rules[v.rule] = (rules[v.rule] || 0) + 1;
    out[version.id] = {
      runs: mine.length,
      scenarios: Object.keys(byScenario).length,
      valid: mine.filter(isValid).length,
      expectMet: mine.filter(r => isValid(r) && r.expect.length === 0).length,
      repeatedScenarios: repeated.length,
      consistent: repeated.filter(list => new Set(list.map(r => planKey(r.plan))).size === 1).length,
      modelCalls: average(mine.map(r => r.metrics.modelCalls)),
      tokens: average(mine.map(r => r.metrics.promptTokens + r.metrics.completionTokens)),
      ms: average(mine.map(r => r.metrics.durationMs)),
      rules,
    };
  }
  return out;
}

/**
 * Requirements gaps: scenarios where versions disagree or a version breaks a rule.
 *
 * A scenario is a gap when the valid plans of different versions differ, or when one
 * version's runs disagree with each other. Its question comes from the scenario's probe:
 * a card question (Q1-Q4) or a new one. A disagreement on a scenario with no probe is
 * reported as unexplained, to be turned into a question by a person.
 *
 * :return: [{scenario, question, known, plans: {versionId: [planKey...]}}].
 */
export function findGaps(runs, scenarios) {
  const gaps = [];
  for (const scenario of scenarios) {
    const mine = runs.filter(r => r.scenario === scenario.id && isValid(r));
    const plans = {};
    for (const r of mine) (plans[r.version] ||= []).push(planKey(r.plan));
    const distinct = new Set(Object.values(plans).flat());
    if (distinct.size < 2) continue;
    const probe = scenario.probes || null;
    gaps.push({
      scenario: scenario.id,
      title: scenario.title,
      question: probe ? (CARD_QUESTIONS[probe] || probe) : "The versions disagree and no rule decides it. Unexplained: review the plans.",
      known: probe ? (CARD_QUESTIONS[probe] ? probe : "new") : "unexplained",
      plans,
    });
  }
  return gaps;
}

function groupBy(list, key) {
  const out = {};
  for (const item of list) (out[key(item)] ||= []).push(item);
  return out;
}

function average(values) {
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10 : 0;
}
