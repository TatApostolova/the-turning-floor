// Website actions for the two AI versions of "Plan my term" (the Lab only).
//
// Version A (agent) gets the studio's four reads, the same tools the studio assistant has.
// Version C (hybrid) gets one tool, rank_term_plans: the AI turns the visitor's goal into
// style weights, and code finds the plans that meet every hard rule.
// Each planner's agent-manifest.json picks its tools with actions.agentTools.
import { STYLES } from "../studio-data.js";
import { findClass } from "../studio-rules.js";
import { SiteActions, describeClass, money } from "../../site-actions.js";
import { REQUEST_SCHEMA, normaliseRequest } from "./plan-spec.js";
import { rankPlans, MAX_WEIGHT } from "./coded-planner.js";

/** How many plans rank_term_plans returns. */
export const RANKED_PLANS = 3;

/** JSON Schema of rank_term_plans: the plan request plus a weight for each style. */
export const RANK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [...REQUEST_SCHEMA.required, "weights"],
  properties: {
    ...REQUEST_SCHEMA.properties,
    weights: {
      type: "object",
      additionalProperties: false,
      required: STYLES.map(s => s.id),
      description: `How well each style fits the visitor's goal: 0 not at all (left out), 1 a little, 2 well, ${MAX_WEIGHT} exactly what they asked for.`,
      properties: Object.fromEntries(STYLES.map(s => [s.id, { type: "integer", minimum: 0, maximum: MAX_WEIGHT }])),
    },
  },
};

/**
 * The best plans for a request and the AI's style weights.
 *
 * :return: {ok: true, plans: [{classIds, total, totalText, classes}]} best first, or
 *   {ok: false, reason}.
 */
export function rankTermPlans(args) {
  const { weights, ...raw } = args || {};
  const checked = normaliseRequest(raw);
  if (!checked.ok) return checked;
  const plans = rankPlans(checked.request, weights || {}, RANKED_PLANS).map(plan => ({
    classIds: plan.classIds,
    total: plan.total,
    totalText: money(plan.total),
    classes: plan.classIds.map(id => describeClass(findClass(id))),
  }));
  return {
    ok: true,
    plans,
    note: plans.length ? "Every plan here meets the studio's rules. Pick one; do not change its classes or total." : "No plan meets the rules for these weights, days, level, partner and budget.",
  };
}

/** The action definition for rank_term_plans. */
export function rankTermPlansAction() {
  return {
    name: "rank_term_plans",
    description: "Finds the term plans that meet all the studio's rules (level, partner, free places, days, no clashes, budget, one class per style) and ranks them by your style weights. Returns up to 3 plans, best first, each with its classes and total.",
    effect: "read",
    inputSchema: RANK_SCHEMA,
    execute: rankTermPlans,
  };
}

/**
 * Register the planner actions.
 *
 * :param actions: The runtime registry facade with a register(definition) method.
 */
export function registerActions(actions) {
  for (const definition of SiteActions.definitions().filter(d => d.effect === "read")) actions.register(definition);
  actions.register(rankTermPlansAction());
}
