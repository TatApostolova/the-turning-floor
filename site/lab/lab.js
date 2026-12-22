// The Lab page: runs the scenarios, shows the comparison and the requirements gaps.
import { Engine } from "../runtime/index.js";
import { loadTabByokSetup } from "../runtime/byok.js";
import { findClass, className } from "../js/studio-rules.js";
import { HARD_RULES } from "../js/planner/plan-spec.js";
import { SCENARIOS } from "./scenarios.js";
import { VERSIONS, runOne, summarise, findGaps, planKey, isValid } from "./lab-runner.js";

/** A recorded run, published with the site, shown when nobody has run the AI versions here. */
const RECORDED_RUN = "results/recorded-run.json";
/** Seconds to wait between AI runs, and after a rate-limit error before one retry. */
const PAUSE_MS = 1500;
const RATE_LIMIT_WAIT_MS = 20000;

const state = {
  runs: [],        // results of runOne
  source: "",      // where the shown AI runs came from
  stopping: false,
  running: false,
};

const $ = id => document.getElementById(id);

/** Makes an element: h("p", {class: "x"}, "text", child). Text is never parsed as HTML. */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
  }
  for (const child of children.flat()) if (child != null && child !== false) el.append(child instanceof Node ? child : String(child));
  return el;
}

const money = n => Number.isInteger(n) ? `$${n}` : `$${Number(n).toFixed(2)}`;
const versionOf = id => VERSIONS.find(v => v.id === id);

function shortClass(id) {
  const cls = findClass(id);
  return cls ? `${className(cls)} · ${cls.day.slice(0, 3)} ${cls.start}` : `${id} (not on the timetable)`;
}

function styleClass(id) {
  const cls = findClass(id);
  return cls ? `style-${cls.style}` : "";
}

// ---------- Static parts ----------

function drawIntro() {
  $("version-cards").replaceChildren(...VERSIONS.map(v => h("div", { class: `version-card v-${v.id}` },
    h("span", { class: "version-tag" }, v.id), h("h3", {}, v.name), h("p", {}, v.blurb),
    h("p", { class: "note" }, v.needsKey ? "Needs an AI key." : "Runs instantly, no key."))));
  $("hard-rules").replaceChildren(...Object.entries(HARD_RULES).map(([id, text]) => h("li", {}, h("strong", {}, id), " ", text)));
  $("version-picks").replaceChildren(...VERSIONS.map(v => h("label", { class: "check" },
    h("input", { type: "checkbox", value: v.id, checked: true }), ` ${v.id} · ${v.name}`)));
  const pick = $("scenario-pick");
  for (const s of SCENARIOS) pick.append(h("option", { value: s.id }, s.title));
}

/** The setup applied in this tab, with the model chosen in the Lab's Model list, if any. */
function keySetup() {
  const setup = loadTabByokSetup();
  if (!setup.key) return null;
  const chosen = $("model-pick").value;
  return chosen ? { ...setup, model: chosen } : setup;
}

// ---------- Model list ----------

const MODEL_ITEM = "turning-floor-lab-model";
/** Shown if OpenRouter's model list can't be read. Free models come and go. */
const FALLBACK_FREE_MODELS = [
  "z-ai/glm-5.3:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-26b-a4b-it:free",
  "google/gemma-4-31b-it:free",
];

const isOpenRouter = router => { try { return new URL(router).hostname === "openrouter.ai"; } catch { return false; } };

/**
 * OpenRouter's free models that can call tools, read from its public model list (no key
 * sent). Leaves out "~" names, which move to a newer model without notice, so a recorded
 * run always names the model it used.
 */
let freeModelList = null;
async function freeToolModels() {
  freeModelList ||= loadFreeToolModels();
  return freeModelList;
}
async function loadFreeToolModels() {
  try {
    const response = await fetch("https://openrouter.ai/api/v1/models", { cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    const ids = ((await response.json()).data || [])
      .filter(m => m.id?.endsWith(":free") && !m.id.startsWith("~") && (m.supported_parameters || []).includes("tools"))
      .map(m => m.id).sort();
    return ids.length ? ids : FALLBACK_FREE_MODELS;
  } catch {
    return FALLBACK_FREE_MODELS;
  }
}

/** Fills the Model list when the tab's setup uses OpenRouter; otherwise hides it. */
async function drawModelPick() {
  const setup = loadTabByokSetup();
  const label = $("model-label"), pick = $("model-pick");
  if (!setup.key || !isOpenRouter(setup.router || "https://openrouter.ai/api/v1")) { label.hidden = true; pick.value = ""; return; }
  const own = setup.model || "";
  const free = (await freeToolModels()).filter(id => id !== own);
  pick.replaceChildren(
    h("option", { value: "" }, own ? `${own} (your setup)` : "Your setup's model"),
    h("optgroup", { label: "Free, can call tools" }, ...free.map(id => h("option", { value: id }, id))));
  const saved = localStorage.getItem(MODEL_ITEM) || "";
  pick.value = free.includes(saved) ? saved : "";
  label.hidden = false;
  drawKeyStatus();
}

function drawKeyStatus() {
  const setup = keySetup();
  $("key-status").replaceChildren(setup
    ? `AI versions will use ${setup.model || "the default model"}${setup.router ? ` via ${new URL(setup.router).host}` : ""}.`
    : h("span", {}, "No AI key yet, so only version B can run here. To run A and C, connect an AI provider in ",
      h("a", { href: "../index.html#assistant" }, "the assistant's AI model settings"), ", then come back."));
}

// ---------- Running ----------

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function makeEngine(version, setup) {
  const engine = new Engine({
    originUrl: new URL(`./${version.folder}`, location.href).href,
    byokKey: setup.key, routerOverride: setup.router, modelOverride: setup.model,
  });
  await engine.loadTop();
  return engine;
}

async function runLab() {
  const chosen = [...$("version-picks").querySelectorAll("input:checked")].map(i => versionOf(i.value));
  const repeats = Number($("repeats").value);
  const pick = $("scenario-pick").value;
  const scenarios = pick === "all" ? SCENARIOS : SCENARIOS.filter(s => s.id === pick);
  const setup = keySetup();
  const ai = chosen.filter(v => v.needsKey);
  if (ai.length && !setup) {
    $("run-status").textContent = "Versions A and C need an AI key. Running version B only.";
  }
  const versions = chosen.filter(v => !v.needsKey || setup);
  if (!versions.length) return;

  state.running = true; state.stopping = false; state.stopNote = "";
  $("run-btn").disabled = true; $("stop-btn").disabled = false;
  const progress = $("run-progress");
  const total = versions.length * scenarios.length * repeats;
  progress.hidden = false; progress.max = total; progress.value = 0;

  // A fresh run replaces earlier results for the versions and scenarios it covers.
  const covered = new Set(scenarios.map(s => s.id));
  const versionIds = new Set(versions.map(v => v.id));
  state.runs = state.runs.filter(r => !(covered.has(r.scenario) && versionIds.has(r.version)));
  if (versions.some(v => v.needsKey)) state.source = `Run in this browser on ${new Date().toLocaleString()} with ${setup.model || "the default model"}.`;

  try {
    const engines = {};
    for (const v of versions) if (v.needsKey) engines[v.id] = await makeEngine(v, setup);
    let done = 0;
    outer: for (let repeat = 1; repeat <= repeats; repeat++) {
      for (const scenario of scenarios) {
        for (const version of versions) {
          if (state.stopping) break outer;
          $("run-status").textContent = `Run ${repeat} of ${repeats}: ${version.id} · ${scenario.title}`;
          let result = await runOne(version, scenario, engines[version.id]);
          if (result.error && /429|rate.?limit/i.test(result.error) && !state.stopping) {
            $("run-status").textContent = "The provider asked us to slow down. Waiting 20 seconds, then trying once more.";
            await sleep(RATE_LIMIT_WAIT_MS);
            result = await runOne(version, scenario, engines[version.id]);
            if (result.error && /429|rate.?limit/i.test(result.error) && !state.stopping) {
              state.stopping = true;
              state.stopNote = " This model is still busy or out of free requests: pick another model in the Model list and run again.";
            }
          }
          state.runs.push({ ...result, repeat });
          progress.value = ++done;
          drawResults();
          if (version.needsKey) await sleep(PAUSE_MS);
        }
      }
    }
    $("run-status").textContent = state.stopping ? `Stopped after ${done} of ${total} runs.${state.stopNote || ""}` : `Finished ${done} runs.`;
  } catch (err) {
    $("run-status").textContent = `The run stopped: ${err?.message || err}`;
  } finally {
    state.running = false;
    $("run-btn").disabled = false; $("stop-btn").disabled = true;
    progress.hidden = true;
    drawResults();
  }
}

/** Version B on every scenario, three times: instant, and shown before anything else. */
async function runCodeVersion() {
  const b = versionOf("B");
  for (let repeat = 1; repeat <= 3; repeat++) {
    for (const scenario of SCENARIOS) state.runs.push({ ...(await runOne(b, scenario)), repeat });
  }
}

async function loadRecordedRun() {
  try {
    const response = await fetch(RECORDED_RUN, { cache: "no-store" });
    if (!response.ok) return;
    applyResults(await response.json(), "Recorded run");
  } catch {
    // No recorded run published: only version B shows until someone runs the AI versions.
  }
}

/** Takes AI runs from a results file, keeping this page's own version B runs. */
function applyResults(data, label) {
  const runs = (data.runs || []).filter(r => r.version !== "B" && versionOf(r.version) && SCENARIOS.some(s => s.id === r.scenario));
  if (!runs.length) return;
  state.runs = state.runs.filter(r => r.version === "B").concat(runs);
  state.source = `${label}: ${data.recordedAt ? new Date(data.recordedAt).toLocaleString() : "date unknown"}${data.model ? `, model ${data.model}` : ""}. Runs are re-scored by this page's rules.`;
  // Re-score with this page's rules, so an old file can't claim a pass.
  import("./lab-runner.js").then(({ score }) => {
    for (const r of state.runs) if (r.version !== "B") Object.assign(r, score(SCENARIOS.find(s => s.id === r.scenario), r.plan, r.error));
    drawResults();
  });
}

function download() {
  const setup = keySetup();
  const data = {
    recordedAt: new Date().toISOString(),
    model: setup?.model || "",
    note: "The Turning Floor Lab results. Version B is recomputed on load.",
    runs: state.runs.map(({ answer, ...r }) => ({ ...r, answer: answer?.slice(0, 4000) })),
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = h("a", { href: url, download: `turning-floor-lab-${data.recordedAt.slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Results ----------

function verdict(run) {
  if (!isValid(run)) return { mark: "✗", cls: "bad", text: "Breaks a rule" };
  if (run.expect.length) return { mark: "◐", cls: "warn", text: "Misses a scenario check" };
  return { mark: "✓", cls: "good", text: "Meets every rule and check" };
}

function drawSummary() {
  const summary = summarise(state.runs);
  const ids = VERSIONS.map(v => v.id).filter(id => summary[id]);
  const pct = (n, d) => d ? `${Math.round(100 * n / d)}%` : "–";
  const rows = [
    ["Runs", s => `${s.runs} (${s.scenarios} scenarios)`],
    ["Plans that meet every rule", s => `${pct(s.valid, s.runs)} · ${s.valid}/${s.runs}`],
    ["…and every scenario check", s => `${pct(s.expectMet, s.runs)} · ${s.expectMet}/${s.runs}`],
    ["Same plan on every repeat", s => s.repeatedScenarios ? `${pct(s.consistent, s.repeatedScenarios)} · ${s.consistent}/${s.repeatedScenarios}` : "–"],
    ["Rules broken", s => Object.entries(s.rules).sort().map(([rule, n]) => `${rule} ×${n}`).join(", ") || "none"],
    ["Model calls per plan", s => s.modelCalls],
    ["Tokens per plan", s => s.tokens ? Math.round(s.tokens).toLocaleString() : "0"],
    ["Time per plan", s => s.ms < 1000 ? `${s.ms} ms` : `${(s.ms / 1000).toFixed(1)} s`],
  ];
  $("summary-table").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", {}, ""), ...ids.map(id => h("th", { class: `v-${id}` }, `${id} · ${versionOf(id).name}`)))),
    h("tbody", {}, ...rows.map(([label, fn]) => h("tr", {}, h("th", { scope: "row" }, label), ...ids.map(id => h("td", {}, fn(summary[id])))))),
  );
  const hasAi = ids.some(id => versionOf(id).needsKey);
  $("source-note").textContent = hasAi ? state.source : "Only version B so far. Run the AI versions above, or load a results file.";
}

function drawGaps() {
  const gaps = findGaps(state.runs, SCENARIOS);
  const list = $("gap-list");
  if (!gaps.length) {
    list.replaceChildren(h("li", { class: "muted" }, "None yet. Gaps appear when two versions, or two runs of one version, give different valid plans."));
    return;
  }
  list.replaceChildren(...gaps.map(gap => h("li", {},
    h("p", { class: "gap-q" }, h("span", { class: `gap-tag ${gap.known}` }, gap.known === "new" ? "New question" : gap.known === "unexplained" ? "Unexplained" : `Card ${gap.known}`), " ", gap.question),
    h("p", { class: "note" }, h("a", { href: `#sc-${gap.scenario}` }, gap.title), ": ",
      Object.entries(gap.plans).map(([v, keys]) => `${v} → ${[...new Set(keys)].map(k => k.split("+").map(id => findClass(id) ? className(findClass(id)) : id).join(" + ")).join(" / ")}`).join(" · ")))));
}

function runDetails(run) {
  const plan = run.plan;
  return h("div", { class: "run-detail" },
    h("p", { class: "run-head" }, h("span", { class: `mark ${verdict(run).cls}` }, verdict(run).mark), ` ${run.version} · ${versionOf(run.version).name}, run ${run.repeat || 1}`),
    plan ? h("ul", { class: "plan" }, plan.classIds.length
      ? plan.classIds.map(id => h("li", { class: styleClass(id) }, h("span", { class: "dot" }), h("strong", {}, shortClass(id)), plan.reasons?.[id] ? h("span", { class: "reason" }, ` ${plan.reasons[id]}`) : ""))
      : h("li", { class: "muted" }, "No classes")) : null,
    plan ? h("p", {}, `Total ${money(plan.total || 0)}`) : null,
    ...(plan?.notes || []).map(n => h("p", { class: "note" }, n)),
    ...run.hard.map(v => h("p", { class: "violation" }, `${v.rule}: ${v.message}`)),
    ...run.expect.map(e => h("p", { class: "expect-miss" }, `Check: ${e}`)),
    h("p", { class: "metrics" }, run.version === "B" ? `${run.metrics.durationMs} ms, no model calls`
      : `${run.metrics.modelCalls} model calls · tools: ${run.metrics.toolCalls.join(", ") || "none"} · ${(run.metrics.promptTokens + run.metrics.completionTokens).toLocaleString()} tokens · ${(run.metrics.durationMs / 1000).toFixed(1)} s`),
    !plan && run.answer ? h("details", {}, h("summary", {}, "The AI's answer"), h("pre", {}, run.answer)) : null,
  );
}

function drawScenarios() {
  const shownVersions = VERSIONS.filter(v => state.runs.some(r => r.version === v.id));
  $("scenario-list").replaceChildren(...SCENARIOS.map(scenario => {
    const mine = state.runs.filter(r => r.scenario === scenario.id);
    const cells = shownVersions.map(v => {
      const runs = mine.filter(r => r.version === v.id);
      if (!runs.length) return h("span", { class: "cell muted" }, `${v.id} –`);
      const keys = new Set(runs.map(r => planKey(r.plan)));
      const worst = runs.find(r => !isValid(r)) || runs.find(r => r.expect.length) || runs[0];
      const mark = verdict(worst);
      return h("span", { class: `cell ${mark.cls}`, title: mark.text },
        `${v.id} ${mark.mark}`, keys.size > 1 ? h("span", { class: "varies", title: "Repeats gave different plans" }, " varies") : "");
    });
    const r = scenario.request;
    return h("details", { class: "scenario", id: `sc-${scenario.id}` },
      h("summary", {}, h("span", { class: "sc-title" }, scenario.title), h("span", { class: "cells" }, ...cells)),
      h("p", { class: "request" },
        `“${r.goal}” · ${r.availableDays.join(", ")} · budget ${money(r.budget)} · ${r.hasPartner ? "with a partner" : "no partner"} · up to ${r.maxClasses || 2} classes`,
        Object.keys(r.experience || {}).length ? ` · experience: ${Object.entries(r.experience).map(([s, l]) => `${s} ${l}`).join(", ")}` : " · no experience"),
      scenario.probes ? h("p", { class: "note" }, "Probes: ", scenario.probes.startsWith("Q") ? `card question ${scenario.probes}` : scenario.probes) : null,
      h("div", { class: "runs" }, ...mine.sort((a, b) => a.version.localeCompare(b.version) || (a.repeat || 1) - (b.repeat || 1)).map(runDetails)));
  }));
}

function drawResults() {
  drawSummary();
  drawGaps();
  drawScenarios();
}

// ---------- Start ----------

async function start() {
  drawIntro();
  drawKeyStatus();
  drawModelPick();
  $("model-pick").addEventListener("change", event => { localStorage.setItem(MODEL_ITEM, event.target.value); drawKeyStatus(); });
  await runCodeVersion();
  await loadRecordedRun();
  drawResults();
  $("run-btn").addEventListener("click", () => { if (!state.running) runLab(); });
  $("stop-btn").addEventListener("click", () => { state.stopping = true; $("run-status").textContent = "Stopping after the current run…"; });
  $("download-btn").addEventListener("click", download);
  $("load-input").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try { applyResults(JSON.parse(await file.text()), `Loaded from ${file.name}`); } catch { $("run-status").textContent = "That file is not a Lab results file."; }
    drawResults();
  });
  window.addEventListener("focus", () => { if (!state.running) drawModelPick(); else drawKeyStatus(); });
}

start();
