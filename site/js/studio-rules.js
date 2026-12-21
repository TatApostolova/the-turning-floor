// The Turning Floor's business rules, as pure functions: facts in, answer out, no page.
// The page, the assistant's website_* tools, the coded planner and the Lab's checks all
// use these same functions, so there is one set of rules.
import { CLASSES, LEVELS, PRICES, STYLES, TEACHERS, DAYS } from "./studio-data.js";

/** Experience a student can have in one style, from none to intermediate. */
export const EXPERIENCE = ["none", "beginner", "improver", "intermediate"];

const LEVEL_RANK = Object.fromEntries(LEVELS.map(l => [l.id, l.rank]));

/** Minutes after midnight for an "HH:MM" time. */
export function toMinutes(time) {
  const [h, m] = String(time).split(":").map(Number);
  return h * 60 + m;
}

export function findClass(id, classes = CLASSES) {
  return classes.find(c => c.id === id) || null;
}

export function styleOf(cls) {
  return STYLES.find(s => s.id === cls.style);
}

/** A readable class name, such as "Salsa Improver". The wedding course has its own name. */
export function className(cls) {
  if (cls.style === "wedding") return "Wedding first dance course";
  const level = LEVELS.find(l => l.id === cls.level);
  return `${styleOf(cls).name} ${level.name}`;
}

export function teacherName(cls) {
  return TEACHERS.find(t => t.id === cls.teacher)?.name || "";
}

/**
 * The experience a class expects in its own style: none for Beginner, a finished
 * Beginner term for Improver, a finished Improver term for Intermediate.
 */
export function requiredExperience(cls) {
  return EXPERIENCE[LEVEL_RANK[cls.level] - 1];
}

/**
 * Whether a student's experience in this class's style meets its prerequisite.
 *
 * :param experience: An object of style id to an EXPERIENCE value. A missing style is "none".
 */
export function checkPrerequisite(cls, experience = {}) {
  const has = experience[cls.style] || "none";
  const needs = requiredExperience(cls);
  if (EXPERIENCE.indexOf(has) >= EXPERIENCE.indexOf(needs)) return { ok: true };
  return {
    ok: false,
    reason: `${className(cls)} expects a finished ${needs} term in ${styleOf(cls).name.toLowerCase()} or similar experience.`,
  };
}

/** Whether a student without a partner can join. */
export function checkPartner(cls, hasPartner) {
  if (!styleOf(cls).partnerRequired || hasPartner) return { ok: true };
  return { ok: false, reason: `${className(cls)} needs you to come with a partner.` };
}

/** Whether the class has a free place this term. */
export function checkSpace(cls) {
  if (cls.spacesLeft > 0) return { ok: true };
  return { ok: false, reason: `${className(cls)} is full this term. You can join the waiting list.` };
}

/**
 * Whether two classes overlap in time. Classes that only touch, one ending as the next
 * starts, do not overlap.
 */
export function classesOverlap(a, b) {
  if (a.id === b.id || a.day !== b.day) return false;
  return toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);
}

/** Every pair of classes in the list that overlap, as [idA, idB]. */
export function findClashes(classes) {
  const pairs = [];
  for (let i = 0; i < classes.length; i++) {
    for (let j = i + 1; j < classes.length; j++) {
      if (classesOverlap(classes[i], classes[j])) pairs.push([classes[i].id, classes[j].id]);
    }
  }
  return pairs;
}

/** The term price of one class. */
export function termPrice(cls) {
  return cls.style === "wedding" ? PRICES.weddingCourse : PRICES.termByLevel[cls.level];
}

/**
 * Prices a set of term passes. The multi-class discount counts and applies to every class
 * except the wedding course.
 *
 * :return: lines, subtotal, discountRate, discount and total, in dollars.
 */
export function quoteTerm(classes) {
  const lines = classes.map(c => ({ classId: c.id, name: className(c), price: termPrice(c) }));
  const discountable = classes.filter(c => c.style !== "wedding");
  const tier = PRICES.multiClassDiscount.find(t => discountable.length >= t.minClasses);
  const discountRate = tier ? tier.rate : 0;
  const discountableTotal = discountable.reduce((sum, c) => sum + termPrice(c), 0);
  const subtotal = lines.reduce((sum, l) => sum + l.price, 0);
  const discount = Math.round(discountableTotal * discountRate * 100) / 100;
  return { lines, subtotal, discountRate, discount, total: Math.round((subtotal - discount) * 100) / 100 };
}

/**
 * Filters the timetable. Every filter is optional.
 *
 * :param filters: style, level, day, days (a list), openOnly, and maxTermPrice.
 */
export function searchClasses(filters = {}, classes = CLASSES) {
  return classes
    .filter(c => !filters.style || c.style === filters.style)
    .filter(c => !filters.level || c.level === filters.level)
    .filter(c => !filters.day || c.day === filters.day)
    .filter(c => !filters.days || filters.days.includes(c.day))
    .filter(c => !filters.openOnly || c.spacesLeft > 0)
    .filter(c => filters.maxTermPrice == null || termPrice(c) <= filters.maxTermPrice)
    .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || toMinutes(a.start) - toMinutes(b.start));
}

/**
 * Whether a trial class can be booked. A trial is one paid taster class: Beginner
 * classes only, not the wedding course, with a free place, one per email address.
 *
 * :param existingTrials: The trials already booked, each with an email.
 */
export function checkTrial(cls, email, existingTrials = []) {
  if (!cls) return { ok: false, field: "classId", reason: "Choose a class for your trial." };
  if (cls.style === "wedding") return { ok: false, field: "classId", reason: "The wedding course has no trial class. Contact us to ask about it." };
  if (cls.level !== "beginner") return { ok: false, field: "classId", reason: "Trial classes are for Beginner classes only." };
  const space = checkSpace(cls);
  if (!space.ok) return { ok: false, field: "classId", reason: space.reason };
  const normalised = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalised)) return { ok: false, field: "email", reason: "Enter a valid email address." };
  if (existingTrials.some(t => t.email === normalised)) return { ok: false, field: "email", reason: "This email address has already booked a trial class." };
  return { ok: true };
}
