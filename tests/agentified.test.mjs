// Checks that the studio's network, manifest, site actions and confirmation dialog work
// together, using the real runtime and a scripted model. No LLM provider is called.
// Run with: npm test
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../site/runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../site/runtime/kernel.js";
import { buildToolTable, runAgent } from "../site/runtime/runner.js";
import { TraceBus } from "../site/runtime/trace.js";
import { ScriptedModel } from "./scripted_model.mjs";
import { registerActions } from "../site/site-actions.js";
import { registerActions as registerBridgeActions } from "../site/bridge/bridge-actions.js";
import { AssistantMount } from "../site/site.js";
import { trialBook } from "../site/js/trial-book.js";
import { CLASSES } from "../site/js/studio-data.js";
import { findClass } from "../site/js/studio-rules.js";

const NETWORK = "turning_floor_studio";
const BASE = "http://localhost:8080";
const SCOPE = { base: BASE, network: NETWORK };
// Most characters one model call may send: the system prompt and every tool definition.
const CALL_BUDGET = 16000;

const config = JSON.parse(await readFile(new URL(`../site/${NETWORK}.network.json`, import.meta.url), "utf8"));
const manifest = JSON.parse(await readFile(new URL("../site/agent-manifest.json", import.meta.url), "utf8"));
const network = new AgentNetwork(config, NETWORK);

async function registry() {
  const reg = new ActionRegistry();
  await registerActions({ register: reg.register.bind(reg, SCOPE) });
  return reg;
}

function context(reg, model, confirm) {
  return {
    network, manifest, actions: reg, baseOrigin: BASE, displayOrigin: new URL(BASE).host,
    trace: new TraceBus(), isTop: true, frontMan: network.findFrontMan(), history: [],
    llm: model, confirmWebsiteActions: confirm,
  };
}

async function toolTable(ctx) {
  return buildToolTable(ctx, network.getAgentSpec(network.findFrontMan()), [], null);
}

/** Runs one action directly through the registry, as the runtime would. */
async function run(reg, name, args, confirm = async () => true) {
  const ref = reg.catalog(SCOPE).find(e => e.name === name).ref;
  const plan = reg.prepare({ kind: "action", action: ref, arguments: args });
  const receipts = await reg.execute(plan, confirm, `test-${name}`);
  return receipts ? receipts[0] : { status: "cancelled" };
}

/** What the page shows that an action could change. */
function snapshot() {
  return JSON.stringify({ trials: trialBook.trials, places: CLASSES.map(c => [c.id, c.spacesLeft]) });
}

/** Undo the trials a test booked, so each test starts from the published timetable. */
function resetTrials() {
  for (const t of trialBook.trials) findClass(t.classId).spacesLeft += 1;
  trialBook.trials.length = 0;
}

test("the network is valid and names every website action the manifest lists", async () => {
  assert.deepEqual(validateNetwork(network).errors, []);
  const reg = await registry();
  const registered = reg.catalog(SCOPE);
  for (const name of manifest.actions.agentTools) {
    const entry = registered.find(e => e.name === name);
    assert.ok(entry, `${name} is registered`);
    assert.equal(entry.availability || "local-only", "local-only");
  }
  const tools = await toolTable(context(reg, null, async () => true));
  for (const name of manifest.actions.agentTools) assert.ok(tools.toolByName.get(`website_${name}`), `website_${name} is offered`);
});

test("one model call stays within the size budget", async () => {
  const reg = await registry();
  const model = new ScriptedModel([{ text: "Hello" }]);
  await runAgent(context(reg, model, async () => true), network.findFrontMan(), "Hi", null, []);
  const size = JSON.stringify(model.calls[0].messages[0]).length + JSON.stringify(model.calls[0].tools).length;
  assert.ok(size < CALL_BUDGET, `first call sends ${size} characters`);
});

test("the agent reads the timetable through a website tool and the page is unchanged", async () => {
  resetTrials();
  const reg = await registry();
  const before = snapshot();
  const model = new ScriptedModel([
    { tool: "website_search_classes", arguments: { day: "Saturday", openOnly: true } },
    { text: "Salsa and swing on Saturday." },
  ]);
  const result = await runAgent(context(reg, model, async () => true), network.findFrontMan(), "Saturday classes?", null, []);
  const [receipt] = model.toolResults(1);
  assert.equal(receipt.status, "succeeded");
  assert.deepEqual(receipt.result.classes.map(c => c.classId), ["salsa-beg-sat", "swing-beg-sat"]);
  assert.equal(receipt.result.classes[0].termPrice, "$120");
  assert.equal(result.text, "Salsa and swing on Saturday.");
  assert.equal(snapshot(), before);
});

test("studio info carries prices, discount rules and every policy", async () => {
  const reg = await registry();
  const { result } = await run(reg, "get_studio_info", {});
  assert.equal(result.prices.termPassByLevel.Improver, "$135");
  assert.equal(result.prices.trialClass, "$15");
  assert.deepEqual(result.prices.multiClassDiscount, ["2 term passes: 10% off", "3 or more term passes: 15% off"]);
  assert.ok(result.policies.some(p => p.title === "Refunds and transfers" && p.text.includes("second week")));
  assert.ok(result.policies.some(p => p.title === "Signing up and paying"));
});

test("class fit reports each rule", async () => {
  const reg = await registry();
  const fit = async args => (await run(reg, "check_class_fit", args)).result;
  assert.equal((await fit({ classId: "salsa-imp-mon", experience: "beginner", hasPartner: false })).canJoin, true);
  const tooNew = await fit({ classId: "salsa-imp-mon", experience: "none", hasPartner: false });
  assert.equal(tooNew.canJoin, false);
  assert.match(tooNew.problems[0], /finished beginner term/);
  const noPartner = await fit({ classId: "ballroom-beg-tue", experience: "none", hasPartner: false });
  assert.match(noPartner.problems.join(" "), /partner/);
  const full = await fit({ classId: "salsa-beg-mon", experience: "none", hasPartner: false });
  assert.match(full.problems.join(" "), /full/);
});

test("term quotes match amounts worked out by hand", async () => {
  const reg = await registry();
  const quote = async ids => (await run(reg, "quote_term", { classIds: ids })).result;
  const one = await quote(["salsa-beg-sat"]);
  assert.deepEqual([one.subtotal, one.discount, one.total], ["$120", "none", "$120"]);
  // 120 + 120 = 240, 10% off = 216.
  const two = await quote(["salsa-beg-sat", "swing-beg-sat"]);
  assert.equal(two.total, "$216");
  assert.deepEqual(two.clashes, []); // back to back, 11:00-12:00 then 12:00-13:00
  // 120 + 120 + 150 = 390, 15% off = 331.50.
  const three = await quote(["salsa-beg-sat", "swing-beg-sat", "contemp-int-thu"]);
  assert.equal(three.total, "$331.50");
  // The wedding course neither counts towards nor gets the discount: 120 + 220 = 340.
  const wedding = await quote(["salsa-beg-sat", "wedding-wed"]);
  assert.deepEqual([wedding.discount, wedding.total], ["none", "$340"]);
  // Two discountable classes plus the wedding course: (120 + 135) * 0.9 + 220 = 449.50.
  const mixed = await quote(["salsa-beg-sat", "salsa-imp-mon", "wedding-wed"]);
  assert.equal(mixed.total, "$449.50");
  const thursday = await quote(["swing-imp-thu", "ballroom-int-thu"]);
  assert.equal(thursday.clashes.length, 1);
  assert.match(thursday.clashes[0], /Swing Improver \(Thursday 19:00\) overlaps Ballroom Intermediate \(Thursday 19:30\)/);
  assert.match((await quote(["wedding-sat"])).full[0], /full/);
  const repeated = await quote(["salsa-beg-sat", "salsa-beg-sat"]);
  assert.equal(repeated.ok, false);
});

test("booking a trial is not offered without a confirmation callback", async () => {
  const reg = await registry();
  const tools = await toolTable(context(reg, null, undefined));
  assert.equal(tools.toolByName.get("website_book_trial"), undefined);
});

test("a declined trial booking changes nothing", async () => {
  resetTrials();
  const reg = await registry();
  const before = snapshot();
  const receipt = await run(reg, "book_trial", { classId: "swing-beg-tue", name: "Ana Silva", email: "ana@example.com" }, async () => false);
  assert.equal(receipt.status, "cancelled");
  assert.equal(snapshot(), before);
});

test("an approved trial booking stores the same record as the page's own form", async () => {
  resetTrials();
  const reg = await registry();
  const places = findClass("swing-beg-tue").spacesLeft;
  const receipt = await run(reg, "book_trial", { classId: "swing-beg-tue", name: "  Ana Silva  ", email: "Ana.Silva@Example.com" });
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.ok, true);
  assert.match(receipt.result.confirmationCode, /^TF-[A-Z2-9]{4}$/);
  assert.equal(receipt.result.pay, "$15 at the studio on the day");
  const viaAssistant = { ...trialBook.trials[0], code: "" };
  assert.equal(findClass("swing-beg-tue").spacesLeft, places - 1);
  resetTrials();
  const viaForm = trialBook.book({ classId: "swing-beg-tue", name: "  Ana Silva  ", email: " Ana.Silva@Example.com " });
  assert.deepEqual({ ...viaForm.booking, code: "" }, viaAssistant);
  resetTrials();
});

test("each trial rule refuses through the action without changing anything", async () => {
  resetTrials();
  trialBook.book({ classId: "salsa-beg-sat", name: "Sam Lee", email: "sam@example.com" });
  const reg = await registry();
  const before = snapshot();
  const cases = [
    [{ classId: "swing-beg-tue", name: "   ", email: "x@example.com" }, "name"],
    [{ classId: "swing-beg-tue", name: "x".repeat(81), email: "x@example.com" }, "name"],
    [{ classId: "swing-beg-tue", name: "Kim", email: "SAM@example.com" }, "email"],
  ];
  for (const [args, field] of cases) {
    const { result } = await run(reg, "book_trial", args);
    assert.equal(result.ok, false, JSON.stringify(args));
    assert.equal(result.field, field, JSON.stringify(args));
  }
  // The schema itself stops classes that take no trial and malformed emails, before the
  // site runs: the model gets an "Invalid arguments" error naming the field.
  for (const args of [
    { classId: "salsa-imp-mon", name: "Kim", email: "kim@example.com" },
    { classId: "wedding-wed", name: "Kim", email: "kim@example.com" },
    { classId: "salsa-beg-mon", name: "Kim", email: "kim@example.com" }, // full when the page loads
    { classId: "swing-beg-tue", name: "Kim", email: "kim-at-example.com" },
  ]) {
    const ref = reg.catalog(SCOPE).find(e => e.name === "book_trial").ref;
    assert.throws(() => reg.prepare({ kind: "action", action: ref, arguments: args }), /Invalid arguments/, JSON.stringify(args));
  }
  assert.equal(snapshot(), before);
  resetTrials();
});

test("the confirmation dialog shows the details, and refuses what the site would refuse", async () => {
  resetTrials();
  const item = args => ({ action: "book_trial", origin: BASE, effect: "irreversible", arguments: args });
  const content = AssistantMount.dialogContent(item({ classId: "swing-beg-tue", name: " Ana Silva ", email: " ANA@example.com " }));
  assert.equal(content.title, "Book this trial class?");
  assert.equal(content.confirm, "Book the trial");
  assert.equal(content.decline, "Don't book");
  assert.equal(content.refusal, undefined);
  assert.deepEqual(content.details, {
    "Class": "Swing Beginner, Tuesday 18:30-19:30",
    "Name": "Ana Silva",
    "Email": "ana@example.com",
    "Pay at the studio": "$15",
  });
  for (const args of [
    { classId: "swing-beg-tue", name: "", email: "a@example.com" },
    { classId: "ballroom-imp-tue", name: "A", email: "a@example.com" },
    { classId: "salsa-beg-mon", name: "A", email: "a@example.com" },
    { classId: "swing-beg-tue", name: "A", email: "nope" },
  ]) {
    const refused = AssistantMount.dialogContent(item(args));
    assert.ok(refused.refusal, JSON.stringify(args));
    assert.equal(refused.refusal, trialBook.check(args).reason);
  }
});

test("reads never return a visitor's trial booking", async () => {
  resetTrials();
  trialBook.book({ classId: "swing-beg-sat", name: "Priyanka Secret", email: "hidden.person@example.com" });
  const reg = await registry();
  const results = [
    await run(reg, "get_studio_info", {}),
    await run(reg, "search_classes", {}),
    await run(reg, "check_class_fit", { classId: "swing-beg-sat", experience: "none", hasPartner: false }),
    await run(reg, "quote_term", { classIds: ["swing-beg-sat"] }),
  ];
  const text = JSON.stringify(results);
  for (const secret of ["Priyanka", "hidden.person", trialBook.trials[0].code]) assert.ok(!text.includes(secret), secret);
  resetTrials();
});

test("other sites get the four reads, to any origin, and cannot book", async () => {
  const shared = [];
  await registerBridgeActions({ register: d => shared.push(d) });
  assert.deepEqual(shared.map(d => d.name).sort(), ["check_class_fit", "get_studio_info", "quote_term", "search_classes"]);
  for (const d of shared) {
    assert.equal(d.effect, "read");
    assert.equal(d.availability, "bridge");
    assert.deepEqual(d.callerOrigins, ["*"]);
  }
});
