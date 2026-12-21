// "Plan my term", version B: deterministic code, no AI.
//
// rankPlans() is shared with version C (hybrid): it enumerates every combination of
// classes that meets the card's hard rules and scores it against per-style weights.
// Version B gets those weights from a fixed keyword table (goalWeights); version C gets
// them from an AI that reads the goal.
import { CLASSES, STYLES } from "../studio-data.js";
import {
  EXPERIENCE, className, teacherName, checkPrerequisite, checkPartner, checkSpace,
  classesOverlap, quoteTerm, requiredExperience,
} from "../studio-rules.js";
import { normaliseRequest } from "./plan-spec.js";

/** Weights run from 0 (not wanted) to 3 (exactly what the visitor asked for). */
export const MAX_WEIGHT = 3;

/**
 * Version B's whole understanding of a goal: keyword patterns and the style weights each
 * one gives. A goal can match several rows; each style keeps its highest weight.
 */
export const GOAL_KEYWORDS = [
  { topic: "a wedding first dance", pattern: /wedding|first dance|bride|groom|marry|marri|engaged/, weights: { wedding: 3, ballroom: 2 } },
  { topic: "ballroom dancing", pattern: /ballroom|waltz|foxtrot|quickstep|elegan|classic|strictly/, weights: { ballroom: 3 } },
  { topic: "salsa and Latin dancing", pattern: /salsa|latin|cuban|bachata|mambo/, weights: { salsa: 3 } },
  { topic: "swing dancing", pattern: /swing|lindy|charleston|jazz|vintage|retro|1920|1930|1940/, weights: { swing: 3 } },
  { topic: "expressive, creative movement", pattern: /contemporary|modern|lyrical|express|creativ|artist|ballet|stretch|flexib/, weights: { contemporary: 3 } },
  { topic: "fitness", pattern: /fit|exercise|cardio|energ|workout|weight|active|health|stamina/, weights: { swing: 2, salsa: 1, contemporary: 1 } },
  { topic: "meeting people and having fun", pattern: /social|meet|friend|people|fun|confiden|party|night out|lonely|new in town|shy/, weights: { salsa: 2, swing: 2 } },
  { topic: "relaxing and unwinding", pattern: /stress|relax|calm|mindful|unwind/, weights: { contemporary: 2 } },
];

/**
 * Reads a goal with the keyword table.
 *
 * :return: {weights: style -> 0..3, topics: matched topics by style, recognised}.
 */
export function goalWeights(goal) {
  const text = String(goal || "").toLowerCase();
  const weights = Object.fromEntries(STYLES.map(s => [s.id, 0]));
  const topics = Object.fromEntries(STYLES.map(s => [s.id, null]));
  for (const row of GOAL_KEYWORDS) {
    if (!row.pattern.test(text)) continue;
    for (const [style, weight] of Object.entries(row.weights)) {
      if (weight > weights[style]) {
        weights[style] = weight;
        topics[style] = row.topic;
      }
    }
  }
  const recognised = Object.values(weights).some(w => w > 0);
  if (!recognised) for (const style of Object.keys(weights)) weights[style] = 1;
  return { weights, topics, recognised };
}

/**
 * Whether the class is the visitor's next step in its style: the highest level on this
 * term's timetable that they can join. A swing improver's next step is Swing Improver
 * again when the studio runs no Swing Intermediate class.
 */
function isNextStep(cls, experience) {
  if (cls.style === "wedding") return true;
  const joinable = CLASSES.filter(c => c.style === cls.style && checkPrerequisite(c, experience).ok);
  const top = Math.max(...joinable.map(c => EXPERIENCE.indexOf(requiredExperience(c))));
  return EXPERIENCE.indexOf(requiredExperience(cls)) === top;
}

/** The classes a visitor could join at all, before combining them (H2-H5). */
export function eligibleClasses(request, classes = CLASSES) {
  return classes.filter(cls =>
    request.availableDays.includes(cls.day)
    && checkPrerequisite(cls, request.experience).ok
    && checkPartner(cls, request.hasPartner).ok
    && checkSpace(cls).ok);
}

/**
 * Every plan that meets the hard rules, best first.
 *
 * Score: each class adds its style's weight, plus 0.5 when it is the visitor's next step
 * in that style (S2) or minus 0.5 when it repeats a level they have passed. Classes whose
 * style has weight 0 are left out. Ties go to more classes, then the lower total.
 *
 * :param request: A normalised request.
 * :param weights: style -> 0..3.
 * :param limit: How many plans to return.
 * :return: [{classIds, total, score}].
 */
export function rankPlans(request, weights, limit = 5) {
  const pool = eligibleClasses(request).filter(cls => (weights[cls.style] || 0) > 0);
  const plans = [];
  const walk = (start, chosen) => {
    if (chosen.length) {
      const quote = quoteTerm(chosen);
      if (quote.total <= request.budget + 1e-9) {
        const score = chosen.reduce((sum, cls) => sum + weights[cls.style] + (isNextStep(cls, request.experience) ? 0.5 : -0.5), 0);
        plans.push({ classIds: chosen.map(c => c.id), total: quote.total, score });
      }
    }
    if (chosen.length === request.maxClasses) return;
    for (let i = start; i < pool.length; i++) {
      const cls = pool[i];
      if (chosen.some(c => c.style === cls.style || classesOverlap(c, cls))) continue;
      walk(i + 1, [...chosen, cls]);
    }
  };
  walk(0, []);
  plans.sort((a, b) => b.score - a.score || b.classIds.length - a.classIds.length || a.total - b.total || a.classIds.join().localeCompare(b.classIds.join()));
  return plans.slice(0, limit);
}

/** One sentence on why a class is in a plan. */
function reasonFor(cls, request, topic) {
  const when = `${cls.day} ${cls.start}-${cls.end} with ${teacherName(cls)}`;
  const why = [];
  if (topic) why.push(`it suits your interest in ${topic}`);
  if (cls.style !== "wedding" && isNextStep(cls, request.experience) && cls.level !== "beginner") why.push(`it is your next level in ${cls.style}`);
  if (!why.length) why.push("it fits your days and budget");
  return `${className(cls)}, ${when}: ${why.join(", and ")}.`;
}

/**
 * Version B: plans a term with code only.
 *
 * :param raw: A plan request (see REQUEST_SCHEMA).
 * :return: {ok: true, plan: {classIds, total, reasons, notes}} or {ok: false, reason}.
 */
export function planTermCoded(raw) {
  const checked = normaliseRequest(raw);
  if (!checked.ok) return checked;
  const { request } = checked;
  const goal = goalWeights(request.goal);
  const [best] = rankPlans(request, goal.weights, 1);
  const notes = [];
  if (!goal.recognised) notes.push("I could not match your goal to a style, so I looked at every style equally.");
  if (!best) {
    const eligible = eligibleClasses(request);
    const wanted = eligible.filter(cls => goal.weights[cls.style] > 0);
    notes.push(!eligible.length
      ? "No class fits your days, level and partner situation this term."
      : !wanted.length
        ? "The classes you can join on your days are not in the styles your goal asks for."
        : "No class you can join in the styles you want fits your budget.");
    return { ok: true, plan: { classIds: [], total: 0, reasons: {}, notes } };
  }
  const reasons = {};
  for (const id of best.classIds) {
    const cls = CLASSES.find(c => c.id === id);
    reasons[id] = reasonFor(cls, request, goal.topics[cls.style]);
  }
  if (best.classIds.length < request.maxClasses) notes.push(`Only ${best.classIds.length} class${best.classIds.length === 1 ? "" : "es"} fit${best.classIds.length === 1 ? "s" : ""} your days, budget and goal without clashing.`);
  return { ok: true, plan: { classIds: best.classIds, total: best.total, reasons, notes } };
}
