// Draws the studio page from studio-data.js, and runs the timetable filters and the
// trial booking form. The rules themselves are in studio-rules.js.
import { CLASSES, STYLES, LEVELS, DAYS, PRICES, TERM, STUDIO } from "./studio-data.js";
import { searchClasses, className, teacherName, termPrice } from "./studio-rules.js";
import { trialBook } from "./trial-book.js";
import { styleIcon, scatterSparkles } from "./style-art.js";

const $ = id => document.getElementById(id);

const money = n => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  for (const child of children) node.append(child);
  return node;
}

function fillSelect(select, items) {
  for (const { value, label } of items) select.append(el("option", { value, textContent: label }));
}

function placesText(cls) {
  if (cls.spacesLeft === 0) return "Full · waiting list";
  if (cls.spacesLeft <= 3) return `${cls.spacesLeft} left`;
  return "Places available";
}

function renderTimetable() {
  const filters = {
    style: $("filter-style").value || undefined,
    level: $("filter-level").value || undefined,
    day: $("filter-day").value || undefined,
    openOnly: $("filter-open").checked,
  };
  const rows = searchClasses(filters);
  const body = $("timetable-table").tBodies[0];
  body.replaceChildren(...rows.map(cls => el("tr", { className: `style-${cls.style}${cls.spacesLeft === 0 ? " full" : ""}` },
    el("td", { textContent: cls.day }),
    el("td", { textContent: `${cls.start}–${cls.end}` }),
    el("td", {}, el("span", { className: "dot", ariaHidden: "true" }), el("strong", { textContent: className(cls) }), el("span", { className: "muted small", textContent: ` · ${cls.room}` })),
    el("td", { textContent: teacherName(cls) }),
    el("td", { textContent: money(termPrice(cls)) + (cls.perCouple ? " per couple" : "") }),
    el("td", { className: cls.spacesLeft === 0 ? "places full" : "places", textContent: placesText(cls) }),
  )));
  $("timetable-empty").hidden = rows.length > 0;
}

function renderLevels() {
  $("level-cards").replaceChildren(...LEVELS.map(level => el("article", { className: "card" },
    el("h3", { textContent: level.name }),
    el("p", { textContent: level.description }),
  )));
  $("style-list").replaceChildren(...STYLES.map(style => {
    const card = el("li", { className: `style-card style-${style.id}` });
    card.innerHTML = styleIcon(style.id);
    card.append(el("div", {}, el("h4", { textContent: style.name }), el("p", { textContent: style.note })));
    return card;
  }));
}

function renderPrices() {
  const items = [
    ...LEVELS.map(l => ({ title: `${l.name} term pass`, price: PRICES.termByLevel[l.id], detail: `${TERM.weeks} weekly classes` })),
    { title: "Wedding first dance", price: PRICES.weddingCourse, detail: "Six-week course, per couple" },
    { title: "Drop-in class", price: PRICES.dropIn, detail: "Any class with a free place. Improver and Intermediate need the right experience." },
    { title: "Trial class", price: PRICES.trial, detail: "One Beginner class, one per person" },
  ];
  $("price-grid").replaceChildren(...items.map(i => el("article", { className: "price" },
    el("h3", { textContent: i.title }),
    el("p", { className: "amount", textContent: money(i.price) }),
    el("p", { className: "muted", textContent: i.detail }),
  )));
  const tiers = PRICES.multiClassDiscount.slice().sort((a, b) => a.minClasses - b.minClasses);
  $("discount-note").textContent = `Taking more than one class? ${tiers.map(t => `${t.minClasses}${t === tiers[tiers.length - 1] ? " or more" : ""} term passes: ${Math.round(t.rate * 100)}% off`).join("; ")}. The wedding course is not discounted and does not count towards the discount.`;
  $("trial-price").textContent = money(PRICES.trial);
}

function renderTrialOptions() {
  const select = $("trial-class");
  const chosen = select.value;
  select.replaceChildren(el("option", { value: "", textContent: "Choose a Beginner class" }));
  for (const cls of searchClasses({ level: "beginner" }).filter(c => c.style !== "wedding")) {
    const label = `${className(cls)} · ${cls.day} ${cls.start}${cls.spacesLeft === 0 ? " (full)" : ""}`;
    select.append(el("option", { value: cls.id, textContent: label, disabled: cls.spacesLeft === 0 }));
  }
  select.value = chosen;
}

function setupTrialForm() {
  const form = $("trial-form");
  const error = $("trial-error");
  form.addEventListener("submit", event => {
    event.preventDefault();
    const result = trialBook.book({ classId: $("trial-class").value, name: $("trial-name").value, email: $("trial-email").value });
    for (const field of ["trial-class", "trial-name", "trial-email"]) $(field).removeAttribute("aria-invalid");
    if (!result.ok) {
      error.textContent = result.reason;
      error.hidden = false;
      const fieldId = { classId: "trial-class", name: "trial-name", email: "trial-email" }[result.field];
      if (fieldId) { $(fieldId).setAttribute("aria-invalid", "true"); $(fieldId).focus(); }
      return;
    }
    error.hidden = true;
    form.reset();
    $("trial-confirmation").focus();
  });
}

export function showConfirmation(booking) {
  const box = $("trial-confirmation");
  box.replaceChildren(
    el("h3", { textContent: "Your trial is booked" }),
    el("p", {}, "Confirmation code ", el("strong", { textContent: booking.code })),
    el("p", { textContent: `${booking.className}, ${booking.day} at ${booking.start}. Please arrive ten minutes early and pay ${money(PRICES.trial)} at the front desk.` }),
  );
  box.hidden = false;
}

function init() {
  $("term-line").textContent = `${TERM.name}: ${TERM.weeks} weeks from ${new Date(TERM.starts).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`;
  fillSelect($("filter-style"), STYLES.map(s => ({ value: s.id, label: s.name })));
  fillSelect($("filter-level"), LEVELS.map(l => ({ value: l.id, label: l.name })));
  fillSelect($("filter-day"), DAYS.filter(d => CLASSES.some(c => c.day === d)).map(d => ({ value: d, label: d })));
  $("filters").addEventListener("change", renderTimetable);
  $("footer-address").textContent = STUDIO.address;
  $("footer-phone").textContent = STUDIO.phone;
  scatterSparkles($("stage"), 40);
  scatterSparkles($("trial"), 18);
  renderTimetable();
  renderLevels();
  renderPrices();
  renderTrialOptions();
  setupTrialForm();
  // Bookings made by the assistant show on the page just as the form's own do.
  trialBook.onChange(booking => { renderTimetable(); renderTrialOptions(); showConfirmation(booking); });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
