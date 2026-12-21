// The studio's trial bookings, kept in memory until the page is refreshed. No page code
// here, so the page, the assistant and the Lab can all use it.
import { findClass, checkTrial, className } from "./studio-rules.js";

/** A short confirmation code, such as "TF-7K2Q". */
function newCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "TF-";
  for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)];
  return code;
}

export class TrialBook {
  constructor() {
    this.trials = [];
    this.listeners = new Set();
  }

  /** Calls fn after every change. Returns a function that stops it. */
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Books a trial class. Refuses, and changes nothing, when the rules say no.
   *
   * :param request: classId, name, email.
   * :return: {ok: true, booking} or {ok: false, field, reason}.
   */
  book({ classId, name, email }) {
    const cls = findClass(classId);
    const trimmedName = String(name || "").trim();
    if (!trimmedName) return { ok: false, field: "name", reason: "Enter your name." };
    const check = checkTrial(cls, email, this.trials);
    if (!check.ok) return check;
    const booking = {
      code: newCode(),
      classId: cls.id,
      className: className(cls),
      day: cls.day,
      start: cls.start,
      name: trimmedName,
      email: String(email).trim().toLowerCase(),
    };
    this.trials.push(booking);
    cls.spacesLeft -= 1;
    for (const fn of this.listeners) fn();
    return { ok: true, booking };
  }
}

/** The one trial book the page uses. */
export const trialBook = new TrialBook();
