// The Turning Floor's published facts: styles, levels, teachers, classes and prices.
// Everything here is fictional. The rules that use these facts live in studio-rules.js.

/** The term these classes run in. */
export const TERM = {
  name: "Term 1, 2027",
  starts: "2027-02-01",
  ends: "2027-03-27",
  weeks: 8,
};

/** Dance styles, and whether their classes need you to bring a partner. */
export const STYLES = [
  { id: "salsa", name: "Salsa", partnerRequired: false, note: "Partners rotate during class, so come alone or with a friend." },
  { id: "ballroom", name: "Ballroom", partnerRequired: true, note: "Waltz, foxtrot and quickstep. Please come with a partner." },
  { id: "contemporary", name: "Contemporary", partnerRequired: false, note: "Solo floor and movement work. No partner needed." },
  { id: "swing", name: "Swing", partnerRequired: false, note: "Lindy hop and Charleston. Partners rotate during class." },
  { id: "wedding", name: "Wedding first dance", partnerRequired: true, note: "A six-week course for couples, from first steps to your own routine." },
];

/** Levels in order. Each level after Beginner expects the one before it. */
export const LEVELS = [
  { id: "beginner", name: "Beginner", rank: 1, description: "No experience needed. You learn the basic step, timing and a few simple moves." },
  { id: "improver", name: "Improver", rank: 2, description: "For dancers who have finished a Beginner term in the same style, or have similar experience." },
  { id: "intermediate", name: "Intermediate", rank: 3, description: "For dancers who have finished an Improver term in the same style, or have similar experience." },
];

export const TEACHERS = [
  { id: "ines", name: "Inês Duarte", styles: ["salsa"] },
  { id: "tom", name: "Tom Ashby", styles: ["ballroom", "wedding"] },
  { id: "priya", name: "Priya Nair", styles: ["contemporary"] },
  { id: "leo", name: "Leo Marsh", styles: ["swing"] },
];

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * Prices in dollars. A term pass covers every week of one class. The wedding course is
 * priced per couple and is never discounted.
 */
export const PRICES = {
  termByLevel: { beginner: 120, improver: 135, intermediate: 150 },
  weddingCourse: 220,
  dropIn: 20,
  trial: 15,
  multiClassDiscount: [
    { minClasses: 3, rate: 0.15 },
    { minClasses: 2, rate: 0.10 },
  ],
};

/**
 * The timetable. Times are 24-hour "HH:MM". spacesLeft is how many places are free this
 * term; 0 means the class is full and new students join the waiting list.
 */
export const CLASSES = [
  { id: "salsa-beg-mon", style: "salsa", level: "beginner", day: "Monday", start: "18:30", end: "19:30", teacher: "ines", room: "Studio A", spacesLeft: 0 },
  { id: "salsa-imp-mon", style: "salsa", level: "improver", day: "Monday", start: "19:30", end: "20:30", teacher: "ines", room: "Studio A", spacesLeft: 6 },
  { id: "contemp-beg-mon", style: "contemporary", level: "beginner", day: "Monday", start: "18:00", end: "19:15", teacher: "priya", room: "Studio B", spacesLeft: 9 },
  { id: "swing-beg-tue", style: "swing", level: "beginner", day: "Tuesday", start: "18:30", end: "19:30", teacher: "leo", room: "Studio B", spacesLeft: 11 },
  { id: "ballroom-beg-tue", style: "ballroom", level: "beginner", day: "Tuesday", start: "19:00", end: "20:00", teacher: "tom", room: "Studio A", spacesLeft: 4 },
  { id: "ballroom-imp-tue", style: "ballroom", level: "improver", day: "Tuesday", start: "20:00", end: "21:00", teacher: "tom", room: "Studio A", spacesLeft: 2 },
  { id: "contemp-imp-wed", style: "contemporary", level: "improver", day: "Wednesday", start: "18:30", end: "19:45", teacher: "priya", room: "Studio B", spacesLeft: 7 },
  { id: "wedding-wed", style: "wedding", level: "beginner", day: "Wednesday", start: "19:00", end: "20:00", teacher: "tom", room: "Studio A", spacesLeft: 3, weeks: 6, perCouple: true },
  { id: "salsa-int-wed", style: "salsa", level: "intermediate", day: "Wednesday", start: "20:00", end: "21:00", teacher: "ines", room: "Studio A", spacesLeft: 8 },
  { id: "swing-imp-thu", style: "swing", level: "improver", day: "Thursday", start: "19:00", end: "20:00", teacher: "leo", room: "Studio B", spacesLeft: 5 },
  { id: "ballroom-int-thu", style: "ballroom", level: "intermediate", day: "Thursday", start: "19:30", end: "20:30", teacher: "tom", room: "Studio A", spacesLeft: 6 },
  { id: "contemp-int-thu", style: "contemporary", level: "intermediate", day: "Thursday", start: "20:00", end: "21:15", teacher: "priya", room: "Studio B", spacesLeft: 10 },
  { id: "wedding-sat", style: "wedding", level: "beginner", day: "Saturday", start: "10:00", end: "11:00", teacher: "tom", room: "Studio A", spacesLeft: 0, weeks: 6, perCouple: true },
  { id: "salsa-beg-sat", style: "salsa", level: "beginner", day: "Saturday", start: "11:00", end: "12:00", teacher: "ines", room: "Studio A", spacesLeft: 5 },
  { id: "swing-beg-sat", style: "swing", level: "beginner", day: "Saturday", start: "12:00", end: "13:00", teacher: "leo", room: "Studio B", spacesLeft: 12 },
];

/** Contact details shown on the site. The phone number is a fictional 555 number. */
export const STUDIO = {
  name: "The Turning Floor",
  address: "Unit 3, Mill Yard, Ashcombe",
  phone: "555-0182",
  email: "hello@turningfloor.example",
  minimumAge: 16,
};

/**
 * The studio's policies. policies.html is drawn from this list, and the assistant reads
 * it through website_get_studio_info, so there is one copy.
 */
export const POLICIES = [
  {
    id: "missed-classes",
    title: "Missed classes",
    text: [
      "If you miss a class on your term pass, you can make it up once in the same term, in another class of the same style at the same level or below, if it has a free place. Make-up classes cannot be carried into the next term.",
    ],
  },
  {
    id: "refunds",
    title: "Refunds and transfers",
    text: [
      "You get a full refund if you cancel a term pass before the second week of term. After that, term passes are not refunded, but you can transfer the rest of your term to a friend once, by telling us before their first class.",
      "Trial classes and drop-in classes are paid at the studio on the day and are not refunded.",
    ],
  },
  {
    id: "partners",
    title: "Partners",
    text: [
      "Ballroom classes and the wedding first dance course need you to come with a partner. In salsa and swing, partners rotate during class, so you can come on your own. Contemporary is danced solo.",
    ],
  },
  {
    id: "levels",
    title: "Levels",
    text: [
      "Improver classes expect a finished Beginner term in the same style, and Intermediate classes a finished Improver term, or similar experience elsewhere. If you are unsure, book a trial in the Beginner class or ask your teacher.",
    ],
  },
  {
    id: "age",
    title: "Age",
    text: ["Classes are for adults and young people aged 16 and over."],
  },
  {
    id: "waiting-list",
    title: "Waiting list",
    text: [
      "When a class is full, you can join its waiting list at the front desk. We offer free places in the order people joined, and hold each offer for two days.",
    ],
  },
  {
    id: "signing-up",
    title: "Signing up and paying",
    text: [
      "Term passes, drop-in classes and the wedding course are bought and paid at the studio's front desk, by card or cash. Only trial classes can be booked on this website, and they are paid at the studio on the day.",
    ],
  },
];
