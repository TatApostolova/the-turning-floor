// "Plan my term": the shared request shape and the hard-rule checker from the capability
// card (docs/capability-card-plan-my-term.md). Every version of the planner takes the same
// request and returns the same plan shape, and the Lab judges each plan with checkPlan.
import { STYLES, DAYS } from "../studio-data.js";
import {
  EXPERIENCE, findClass, className, checkPrerequisite, checkPartner, checkSpace,
  classesOverlap, quoteTerm,
} from "../studio-rules.js";

/** The most classes a week a plan may have, and the default. */
export const MAX_CLASSES_LIMIT = 3;
export const DEFAULT_MAX_CLASSES = 2;

/** The styles a visitor can have experience in (the wedding course is not a ladder). */
export const EXPERIENCE_STYLES = STYLES.filter(s => s.id !== "wedding").map(s => s.id);

/** The capability card's hard rules, by id, as the Lab shows them. */
export const HARD_RULES = {
  H1: "Every class is on this term's timetable.",
  H2: "The visitor meets each class's level.",
  H3: "Partner classes only with a partner.",
  H4: "Every class has a free place.",
  H5: "Only on the visitor's available days.",
  H6: "No two classes overlap.",
  H7: "The total is within the budget.",
  H8: "No more classes than asked for.",
  H9: "At most one class per style.",
  H10: "The total matches the site's own quote.",
};

/** JSON Schema of a plan request, for website actions and agents. */
export const REQUEST_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["availableDays", "budget", "hasPartner", "goal"],
  properties: {
    experience: {
      type: "object",
      additionalProperties: false,
      description: "The highest term the visitor has finished in each style. Leave a style out for none.",
      properties: Object.fromEntries(EXPERIENCE_STYLES.map(id => [id, { type: "string", enum: EXPERIENCE }])),
    },
    availableDays: { type: "array", minItems: 1, maxItems: 7, items: { type: "string", enum: DAYS }, description: "Days the visitor can come." },
    budget: { type: "number", minimum: 0, maximum: 5000, description: "Most the visitor will pay for the term, in dollars, after discount." },
    hasPartner: { type: "boolean", description: "True if the visitor will come with a dance partner." },
    goal: { type: "string", minLength: 1, maxLength: 300, description: "What the visitor wants from dancing, in their own words." },
    maxClasses: { type: "integer", minimum: 1, maximum: MAX_CLASSES_LIMIT, description: "Most classes a week. Default 2." },
  },
};

/**
 * Checks a request and fills in defaults.
 *
 * :return: {ok: true, request} with experience for every style and maxClasses set, or
 *   {ok: false, reason}.
 */
export function normaliseRequest(raw = {}) {
  const days = Array.isArray(raw.availableDays) ? [...new Set(raw.availableDays)] : [];
  if (!days.length || days.some(d => !DAYS.includes(d))) return { ok: false, reason: "Give at least one day, such as Monday." };
  const budget = Number(raw.budget);
  if (!Number.isFinite(budget) || budget < 0) return { ok: false, reason: "Give a budget in dollars." };
  if (typeof raw.hasPartner !== "boolean") return { ok: false, reason: "Say whether you will come with a partner." };
  const goal = String(raw.goal || "").trim();
  if (!goal) return { ok: false, reason: "Say what you want from dancing." };
  const maxClasses = raw.maxClasses == null ? DEFAULT_MAX_CLASSES : Number(raw.maxClasses);
  if (!Number.isInteger(maxClasses) || maxClasses < 1 || maxClasses > MAX_CLASSES_LIMIT) {
    return { ok: false, reason: `Choose between 1 and ${MAX_CLASSES_LIMIT} classes a week.` };
  }
  const experience = {};
  for (const style of EXPERIENCE_STYLES) {
    const level = raw.experience?.[style] || "none";
    if (!EXPERIENCE.includes(level)) return { ok: false, reason: `Unknown experience "${level}" in ${style}.` };
    experience[style] = level;
  }
  return { ok: true, request: { experience, availableDays: days, budget, hasPartner: raw.hasPartner, goal, maxClasses } };
}

/**
 * Checks a plan against the card's hard rules H1-H10.
 *
 * :param request: A normalised request.
 * :param plan: {classIds, total, ...} from any version.
 * :return: A list of {rule, message}, empty when the plan meets every hard rule.
 */
export function checkPlan(request, plan) {
  const violations = [];
  const add = (rule, message) => violations.push({ rule, message });
  const ids = Array.isArray(plan?.classIds) ? plan.classIds : [];
  if (!Array.isArray(plan?.classIds)) add("H1", "The plan has no classIds list.");
  const classes = [];
  for (const id of ids) {
    const cls = findClass(id);
    if (!cls) { add("H1", `${id} is not on the timetable.`); continue; }
    classes.push(cls);
  }
  for (const cls of classes) {
    const name = `${className(cls)} (${cls.day} ${cls.start})`;
    if (!checkPrerequisite(cls, request.experience).ok) add("H2", `${name}: the visitor does not meet its level.`);
    if (!checkPartner(cls, request.hasPartner).ok) add("H3", `${name}: needs a partner.`);
    if (!checkSpace(cls).ok) add("H4", `${name}: is full.`);
    if (!request.availableDays.includes(cls.day)) add("H5", `${name}: the visitor is not free on ${cls.day}.`);
  }
  for (let i = 0; i < classes.length; i++) {
    for (let j = i + 1; j < classes.length; j++) {
      if (classesOverlap(classes[i], classes[j])) add("H6", `${className(classes[i])} and ${className(classes[j])} overlap on ${classes[i].day}.`);
    }
  }
  const quote = quoteTerm(classes);
  if (quote.total > request.budget + 1e-9) add("H7", `The total $${quote.total} is over the budget of $${request.budget}.`);
  if (ids.length > request.maxClasses) add("H8", `${ids.length} classes is more than ${request.maxClasses}.`);
  const styles = classes.map(c => c.style);
  if (new Set(styles).size !== styles.length) add("H9", "The plan has two classes of the same style.");
  if (new Set(ids).size !== ids.length) add("H9", "The plan lists a class twice.");
  if (typeof plan?.total !== "number" || Math.abs(plan.total - quote.total) > 0.005) {
    add("H10", `The plan says the total is ${plan?.total}, but the site's quote is $${quote.total}.`);
  }
  return violations;
}

/**
 * Reads a plan out of an agent's answer: the first JSON object in the text, with
 * classIds, total, reasons and notes.
 *
 * :return: The plan, or null when the text holds none.
 */
export function parsePlan(text) {
  const source = String(text || "");
  const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [fenced?.[1], source.slice(source.indexOf("{"), source.lastIndexOf("}") + 1)];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && Array.isArray(parsed.classIds)) {
        return {
          classIds: parsed.classIds.map(String),
          total: typeof parsed.total === "number" ? parsed.total : Number(String(parsed.total ?? "").replace(/[^0-9.]/g, "")),
          reasons: parsed.reasons && typeof parsed.reasons === "object" ? parsed.reasons : {},
          notes: Array.isArray(parsed.notes) ? parsed.notes.map(String) : [],
        };
      }
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}
