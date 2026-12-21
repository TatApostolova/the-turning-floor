// Tests for the "Plan my term" spec checker and the coded planner (version B).
import { test } from "node:test";
import assert from "node:assert/strict";
import { normaliseRequest, checkPlan, parsePlan } from "../site/js/planner/plan-spec.js";
import { planTermCoded, goalWeights, rankPlans } from "../site/js/planner/coded-planner.js";

const req = overrides => normaliseRequest({ availableDays: ["Saturday"], budget: 300, hasPartner: false, goal: "have fun", ...overrides }).request;

test("requests are checked and get defaults", () => {
  assert.equal(normaliseRequest({ availableDays: [], budget: 100, hasPartner: true, goal: "x" }).ok, false);
  assert.equal(normaliseRequest({ availableDays: ["Funday"], budget: 100, hasPartner: true, goal: "x" }).ok, false);
  assert.equal(normaliseRequest({ availableDays: ["Monday"], budget: 100, hasPartner: "yes", goal: "x" }).ok, false);
  assert.equal(normaliseRequest({ availableDays: ["Monday"], budget: 100, hasPartner: true, goal: " " }).ok, false);
  assert.equal(normaliseRequest({ availableDays: ["Monday"], budget: 100, hasPartner: true, goal: "x", maxClasses: 4 }).ok, false);
  const r = req({});
  assert.equal(r.maxClasses, 2);
  assert.equal(r.experience.salsa, "none");
});

test("checkPlan catches every hard rule", () => {
  const r = req({ availableDays: ["Monday", "Thursday"], budget: 200, maxClasses: 2 });
  const rules = plan => checkPlan(r, plan).map(v => v.rule).sort();
  assert.deepEqual(rules({ classIds: ["nope"], total: 0 }), ["H1"]);
  assert.deepEqual(rules({ classIds: ["salsa-imp-mon"], total: 135 }), ["H2"]);
  assert.deepEqual(rules({ classIds: ["salsa-beg-mon"], total: 120 }), ["H4"]);
  assert.deepEqual(rules({ classIds: ["swing-beg-sat"], total: 120 }), ["H5"]);
  assert.ok(rules({ classIds: ["ballroom-int-thu"], total: 150 }).includes("H3"));
  // Swing Improver and Ballroom Intermediate overlap on Thursday (and break H2/H3 too).
  assert.ok(rules({ classIds: ["swing-imp-thu", "ballroom-int-thu"], total: 256.5 }).includes("H6"));
  assert.deepEqual(rules({ classIds: ["contemp-beg-mon", "contemp-int-thu"], total: 1 }).filter(x => x !== "H2"), ["H10", "H7", "H9"].sort());
  const three = req({ availableDays: ["Saturday", "Monday"], budget: 1000, maxClasses: 2 });
  assert.ok(checkPlan(three, { classIds: ["salsa-beg-sat", "swing-beg-sat", "contemp-beg-mon"], total: 306 }).some(v => v.rule === "H8"));
  assert.deepEqual(checkPlan(r, { classIds: ["contemp-beg-mon"], total: 120 }), []);
});

test("parsePlan reads JSON from an agent's answer", () => {
  assert.deepEqual(parsePlan('Here you go:\n```json\n{"classIds":["a"],"total":120,"reasons":{"a":"x"},"notes":[]}\n```'),
    { classIds: ["a"], total: 120, reasons: { a: "x" }, notes: [] });
  assert.equal(parsePlan('{"classIds":["a"],"total":"$331.50"}').total, 331.5);
  assert.equal(parsePlan("no plan here"), null);
});

test("the keyword table reads goals", () => {
  assert.equal(goalWeights("Our wedding is in June").weights.wedding, 3);
  assert.equal(goalWeights("I want to get fit").weights.swing, 2);
  const unknown = goalWeights("something completely different");
  assert.equal(unknown.recognised, false);
  assert.ok(Object.values(unknown.weights).every(w => w === 1));
});

test("rankPlans only returns plans that meet every hard rule", () => {
  const weights = { salsa: 1, ballroom: 1, contemporary: 1, swing: 1, wedding: 1 };
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Saturday"];
  for (const hasPartner of [false, true]) {
    for (const budget of [0, 100, 150, 250, 400, 1000]) {
      for (const maxClasses of [1, 2, 3]) {
        for (const experience of [{}, { salsa: "beginner", swing: "improver", ballroom: "intermediate", contemporary: "beginner" }]) {
          const r = normaliseRequest({ availableDays: days, budget, hasPartner, goal: "x", maxClasses, experience }).request;
          for (const plan of rankPlans(r, weights, 50)) assert.deepEqual(checkPlan(r, plan), [], JSON.stringify({ r, plan }));
        }
      }
    }
  }
});

test("coded plans meet the hard rules and follow the goal", () => {
  const wedding = planTermCoded({ availableDays: ["Wednesday", "Tuesday"], budget: 400, hasPartner: true, goal: "Learn a first dance for our wedding" });
  assert.equal(wedding.ok, true);
  assert.ok(wedding.plan.classIds.includes("wedding-wed"));
  const r = normaliseRequest({ availableDays: ["Wednesday", "Tuesday"], budget: 400, hasPartner: true, goal: "x" }).request;
  assert.deepEqual(checkPlan(r, wedding.plan), []);
  assert.match(wedding.plan.reasons["wedding-wed"], /Wednesday 19:00-20:00 with Tom Ashby/);

  // Progression: a visitor who finished salsa beginner gets the improver class.
  const salsa = planTermCoded({ experience: { salsa: "beginner" }, availableDays: ["Monday", "Saturday"], budget: 200, hasPartner: false, goal: "more salsa", maxClasses: 1 });
  assert.deepEqual(salsa.plan.classIds, ["salsa-imp-mon"]);

  // No partner: no ballroom or wedding, however much the goal asks for it.
  const alone = planTermCoded({ availableDays: ["Tuesday", "Wednesday"], budget: 500, hasPartner: false, goal: "wedding first dance" });
  assert.ok(alone.plan.classIds.every(id => !/ballroom|wedding/.test(id)));

  // Nothing fits: an empty plan with a note, not an invented one.
  const none = planTermCoded({ availableDays: ["Sunday"], budget: 500, hasPartner: false, goal: "salsa" });
  assert.deepEqual(none.plan.classIds, []);
  assert.match(none.plan.notes.join(" "), /No class fits/);
});
