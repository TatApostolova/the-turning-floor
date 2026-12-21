// Tests for the studio's pure rules. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CLASSES, STYLES, LEVELS, TEACHERS, DAYS } from "../site/js/studio-data.js";
import {
  findClass, checkPrerequisite, checkPartner, checkSpace, classesOverlap, findClashes,
  quoteTerm, searchClasses, checkTrial, className,
} from "../site/js/studio-rules.js";

const c = id => findClass(id);

test("timetable data is consistent", () => {
  const ids = new Set();
  for (const cls of CLASSES) {
    assert.ok(!ids.has(cls.id), `duplicate id ${cls.id}`);
    ids.add(cls.id);
    assert.ok(STYLES.some(s => s.id === cls.style), cls.id);
    assert.ok(LEVELS.some(l => l.id === cls.level), cls.id);
    assert.ok(TEACHERS.some(t => t.id === cls.teacher && t.styles.includes(cls.style)), cls.id);
    assert.ok(DAYS.includes(cls.day), cls.id);
    assert.ok(cls.start < cls.end, cls.id);
  }
});

test("prerequisites follow the level ladder within a style", () => {
  assert.equal(checkPrerequisite(c("salsa-beg-sat"), {}).ok, true);
  assert.equal(checkPrerequisite(c("salsa-imp-mon"), {}).ok, false);
  assert.equal(checkPrerequisite(c("salsa-imp-mon"), { salsa: "beginner" }).ok, true);
  assert.equal(checkPrerequisite(c("salsa-int-wed"), { salsa: "beginner" }).ok, false);
  assert.equal(checkPrerequisite(c("salsa-int-wed"), { salsa: "intermediate" }).ok, true);
  // Experience in one style does not count for another.
  assert.equal(checkPrerequisite(c("swing-imp-thu"), { salsa: "intermediate" }).ok, false);
});

test("partner styles need a partner", () => {
  assert.equal(checkPartner(c("ballroom-beg-tue"), false).ok, false);
  assert.equal(checkPartner(c("ballroom-beg-tue"), true).ok, true);
  assert.equal(checkPartner(c("salsa-beg-sat"), false).ok, true);
});

test("full classes have no space", () => {
  assert.equal(checkSpace(c("salsa-beg-mon")).ok, false);
  assert.equal(checkSpace(c("salsa-imp-mon")).ok, true);
});

test("overlapping classes clash, touching ones do not", () => {
  assert.equal(classesOverlap(c("swing-imp-thu"), c("ballroom-int-thu")), true);
  assert.equal(classesOverlap(c("salsa-beg-sat"), c("swing-beg-sat")), false);
  assert.equal(classesOverlap(c("salsa-beg-mon"), c("swing-beg-tue")), false); // different days
  assert.deepEqual(findClashes([c("swing-imp-thu"), c("ballroom-int-thu"), c("contemp-int-thu")]), [
    ["swing-imp-thu", "ballroom-int-thu"],
    ["ballroom-int-thu", "contemp-int-thu"],
  ]);
});

test("multi-class discount skips the wedding course", () => {
  const one = quoteTerm([c("salsa-beg-sat")]);
  assert.deepEqual([one.subtotal, one.discount, one.total], [120, 0, 120]);
  const two = quoteTerm([c("salsa-beg-sat"), c("swing-beg-sat")]);
  assert.deepEqual([two.subtotal, two.discountRate, two.total], [240, 0.10, 216]);
  const three = quoteTerm([c("salsa-beg-sat"), c("swing-beg-sat"), c("contemp-int-thu")]);
  assert.deepEqual([three.subtotal, three.discountRate, three.total], [390, 0.15, 331.5]);
  const withWedding = quoteTerm([c("salsa-beg-sat"), c("wedding-wed")]);
  assert.deepEqual([withWedding.subtotal, withWedding.discountRate, withWedding.total], [340, 0, 340]);
});

test("search filters and sorts by day and time", () => {
  const sat = searchClasses({ day: "Saturday", openOnly: true });
  assert.deepEqual(sat.map(x => x.id), ["salsa-beg-sat", "swing-beg-sat"]);
  const cheap = searchClasses({ maxTermPrice: 120 });
  assert.ok(cheap.every(x => x.level === "beginner" && x.style !== "wedding"));
});

test("trial rules", () => {
  assert.equal(checkTrial(c("salsa-beg-sat"), "a@b.com").ok, true);
  assert.equal(checkTrial(c("salsa-imp-mon"), "a@b.com").ok, false);
  assert.equal(checkTrial(c("salsa-beg-mon"), "a@b.com").ok, false); // full
  assert.equal(checkTrial(c("wedding-wed"), "a@b.com").ok, false);
  assert.equal(checkTrial(c("salsa-beg-sat"), "not-an-email").field, "email");
  assert.equal(checkTrial(c("salsa-beg-sat"), "A@B.com ", [{ email: "a@b.com" }]).ok, false);
});

test("class names read naturally", () => {
  assert.equal(className(c("salsa-imp-mon")), "Salsa Improver");
  assert.equal(className(c("wedding-sat")), "Wedding first dance course");
});
