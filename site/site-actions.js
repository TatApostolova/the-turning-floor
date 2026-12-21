// Registers The Turning Floor's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps the site's own functions: the rules stay in js/studio-rules.js and
// js/trial-book.js, which the page's own forms use too. The modules are imported by the
// same URLs the page uses, so there is one trial book. Operations return
// {ok: false, reason, field} when they refuse input, before changing anything.
import { CLASSES, STYLES, LEVELS, TEACHERS, DAYS, PRICES, TERM, STUDIO, POLICIES } from "./js/studio-data.js";
import {
  EXPERIENCE, findClass, className, teacherName, termPrice, styleOf, requiredExperience,
  checkPrerequisite, checkPartner, checkSpace, findClashes, quoteTerm, searchClasses,
} from "./js/studio-rules.js";
import { trialBook } from "./js/trial-book.js";

/** An amount as the page shows it, such as "$120" or "$331.50". */
export function money(amount) {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

/** The ids of every class, for enums, so the model cannot invent one. */
const CLASS_IDS = CLASSES.map(c => c.id);

/**
 * The classes a trial can be booked in when the page loads: Beginner classes with a free
 * place, not the wedding course, in timetable order. Places only go down while the page is
 * open, so a class left out never becomes bookable; one that fills later is refused by the
 * site's own check.
 */
const TRIAL_CLASS_IDS = searchClasses({ level: "beginner", openOnly: true }).filter(c => c.style !== "wedding").map(c => c.id);

/**
 * Describes one class as the timetable shows it, with its rules spelled out.
 *
 * :param cls: A class from the timetable.
 * :return: Plain JSON data.
 */
export function describeClass(cls) {
  const needs = requiredExperience(cls);
  return {
    classId: cls.id,
    name: className(cls),
    style: styleOf(cls).name,
    level: LEVELS.find(l => l.id === cls.level).name,
    day: cls.day,
    time: `${cls.start}-${cls.end}`,
    teacher: teacherName(cls),
    room: cls.room,
    termPrice: money(termPrice(cls)) + (cls.perCouple ? " per couple" : ""),
    weeks: cls.weeks || TERM.weeks,
    placesLeft: cls.spacesLeft,
    full: cls.spacesLeft === 0,
    partnerRequired: styleOf(cls).partnerRequired,
    expects: needs === "none" ? "No experience needed" : `A finished ${needs} term in ${styleOf(cls).name.toLowerCase()}, or similar experience`,
  };
}

export class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    for (const definition of SiteActions.definitions()) actions.register(definition);
  }

  /** Every action definition, in the order the manifest lists them. */
  static definitions() {
    return [
      SiteActions.studioInfoAction(),
      SiteActions.searchClassesAction(),
      SiteActions.classFitAction(),
      SiteActions.quoteTermAction(),
      SiteActions.bookTrialAction(),
    ];
  }

  // ---------- get_studio_info ----------

  static studioInfoAction() {
    return {
      name: "get_studio_info",
      description: "Read the studio's facts: term dates, dance styles and whether each needs a partner, levels and what each expects, teachers, every price and the multi-class discount, contact details, and all policies (missed classes, refunds, partners, levels, age, waiting list, signing up and paying). Changes nothing. Call it before answering about prices, policies, levels, styles or how to sign up.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.studioInfo,
    };
  }

  static studioInfo() {
    const tiers = PRICES.multiClassDiscount.slice().sort((a, b) => a.minClasses - b.minClasses);
    return {
      studio: { ...STUDIO, fictional: "The Turning Floor is a fictional studio built as a demonstration." },
      term: { ...TERM },
      styles: STYLES.map(s => ({ id: s.id, name: s.name, partnerRequired: s.partnerRequired, note: s.note })),
      levels: LEVELS.map(l => ({ id: l.id, name: l.name, description: l.description })),
      teachers: TEACHERS.map(t => ({ name: t.name, styles: t.styles.map(id => STYLES.find(s => s.id === id).name) })),
      prices: {
        termPassByLevel: Object.fromEntries(LEVELS.map(l => [l.name, money(PRICES.termByLevel[l.id])])),
        weddingCourse: `${money(PRICES.weddingCourse)} per couple, six weeks`,
        dropInClass: money(PRICES.dropIn),
        trialClass: money(PRICES.trial),
        multiClassDiscount: tiers.map(t => `${t.minClasses}${t === tiers[tiers.length - 1] ? " or more" : ""} term passes: ${Math.round(t.rate * 100)}% off`),
        discountNote: "The wedding course is not discounted and does not count towards the discount.",
      },
      policies: POLICIES.map(p => ({ title: p.title, text: p.text.join(" ") })),
      onThisWebsite: "Visitors can read the timetable and book one trial class each. Term passes, drop-ins, the wedding course and the waiting list are handled at the studio's front desk.",
    };
  }

  // ---------- search_classes ----------

  static searchClassesAction() {
    return {
      name: "search_classes",
      description: "Search this term's timetable. Every filter is optional; with none, it lists every class. Returns each class with its classId, day, time, teacher, term price, places left, whether it needs a partner and what experience it expects. Changes nothing. Call it before answering about classes, times, teachers or free places.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          style: { type: "string", enum: STYLES.map(s => s.id), description: "Only this dance style." },
          level: { type: "string", enum: LEVELS.map(l => l.id), description: "Only this level." },
          day: { type: "string", enum: DAYS, description: "Only classes on this day." },
          openOnly: { type: "boolean", description: "True to leave out full classes." },
          maxTermPrice: { type: "number", minimum: 0, maximum: 1000, description: "Only classes whose term price is at most this many dollars." },
        },
      },
      execute: SiteActions.searchClasses,
    };
  }

  static searchClasses(args = {}) {
    const classes = searchClasses(args).map(describeClass);
    return { term: TERM.name, count: classes.length, classes };
  }

  // ---------- check_class_fit ----------

  static classFitAction() {
    return {
      name: "check_class_fit",
      description: "Check whether a visitor can join one class: whether their experience in that class's style meets its level, whether they need a partner, and whether it has a free place. Changes nothing. Call it when a visitor asks if a class suits them; ask for their experience in that style and whether they have a partner first if they have not said.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["classId", "experience", "hasPartner"],
        properties: {
          classId: { type: "string", enum: CLASS_IDS, description: "The class, as a classId from website_search_classes." },
          experience: { type: "string", enum: EXPERIENCE, description: "The highest term the visitor has finished in this class's style, or similar experience: none, beginner, improver or intermediate." },
          hasPartner: { type: "boolean", description: "True if the visitor will come with a dance partner." },
        },
      },
      execute: SiteActions.classFit,
    };
  }

  static classFit({ classId, experience, hasPartner }) {
    const cls = findClass(classId);
    if (!cls) return { ok: false, field: "classId", reason: "There is no class with that id." };
    const checks = {
      experience: checkPrerequisite(cls, { [cls.style]: experience }),
      partner: checkPartner(cls, hasPartner),
      place: checkSpace(cls),
    };
    const problems = Object.values(checks).filter(c => !c.ok).map(c => c.reason);
    return {
      ok: true,
      class: describeClass(cls),
      canJoin: problems.length === 0,
      problems,
    };
  }

  // ---------- quote_term ----------

  static quoteTermAction() {
    return {
      name: "quote_term",
      description: "Price a set of term passes for one person, with the multi-class discount, and list any classes in the set that overlap in time and any that are full. Changes nothing and books nothing. Call it when a visitor asks what several classes would cost together, or whether they fit together.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["classIds"],
        properties: {
          classIds: {
            type: "array",
            minItems: 1,
            maxItems: 8,
            items: { type: "string", enum: CLASS_IDS },
            description: "The classes, as classIds from website_search_classes, each once.",
          },
        },
      },
      execute: SiteActions.quoteTerm,
    };
  }

  static quoteTerm({ classIds }) {
    if (new Set(classIds).size !== classIds.length) return { ok: false, field: "classIds", reason: "List each class only once." };
    const classes = classIds.map(id => findClass(id));
    const quote = quoteTerm(classes);
    const nameOf = id => className(findClass(id)) + ` (${findClass(id).day} ${findClass(id).start})`;
    return {
      ok: true,
      lines: quote.lines.map(l => ({ classId: l.classId, name: l.name, price: money(l.price) })),
      subtotal: money(quote.subtotal),
      discount: quote.discountRate ? `${Math.round(quote.discountRate * 100)}% off the classes it covers: -${money(quote.discount)}` : "none",
      total: money(quote.total),
      clashes: findClashes(classes).map(([a, b]) => `${nameOf(a)} overlaps ${nameOf(b)}`),
      full: classes.filter(c => c.spacesLeft === 0).map(c => `${className(c)} (${c.day} ${c.start}) is full: waiting list at the front desk`),
      howToBuy: "Term passes are bought and paid at the studio's front desk, not on this website.",
    };
  }

  // ---------- book_trial ----------

  static bookTrialAction() {
    return {
      name: "book_trial",
      description: "Book one trial class for the visitor: Beginner classes only, not the wedding course, one per email address, paid at the studio on the day. First ask for the visitor's name and email if they have not given them. The browser asks the visitor to confirm before it books. Returns the confirmation code, or ok false with the site's reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["classId", "name", "email"],
        properties: {
          classId: { type: "string", enum: TRIAL_CLASS_IDS, description: "The Beginner class with a free place, as a classId from website_search_classes." },
          name: { type: "string", minLength: 1, maxLength: 120, description: "The visitor's name, as they gave it." },
          email: { type: "string", format: "email", minLength: 3, maxLength: 120, description: "The visitor's email address, as they gave it." },
        },
      },
      execute: SiteActions.bookTrial,
    };
  }

  static bookTrial(args) {
    const result = trialBook.book(args);
    if (!result.ok) return result;
    const { booking } = result;
    return {
      ok: true,
      confirmationCode: booking.code,
      class: booking.className,
      when: `${booking.day} at ${booking.start}`,
      name: booking.name,
      pay: `${money(PRICES.trial)} at the studio on the day`,
      arrive: "Ten minutes early",
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
