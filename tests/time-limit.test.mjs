// The time each message gets: 90 seconds by default, longer when a page asks (the Lab's version A).
import assert from "node:assert/strict";
import test from "node:test";
import { Engine } from "../site/runtime/engine.js";
import { OUT_OF_TIME, TURN_TIME_LIMIT_MS, consumeAgentBudget, outOfTimeMessage } from "../site/runtime/runner.js";

test("an engine gives each message 90 seconds unless asked for more", () => {
  assert.equal(TURN_TIME_LIMIT_MS, 90_000);
  assert.equal(new Engine({ originUrl: "https://example.test" }).turnTimeLimitMs, 90_000);
  assert.equal(new Engine({ originUrl: "https://example.test", turnTimeLimitMs: 300_000 }).turnTimeLimitMs, 300_000);
  assert.equal(new Engine({ originUrl: "https://example.test", turnTimeLimitMs: -1 }).turnTimeLimitMs, 90_000);
});

test("the out-of-time messages name the message's own limit", () => {
  assert.equal(outOfTimeMessage({}), OUT_OF_TIME);
  assert.match(outOfTimeMessage({ timeLimitMs: 300_000 }), /within the 300 seconds each message gets/);
  assert.equal(consumeAgentBudget({ deadline: 0, timeLimitMs: 300_000, agentCalls: 0, maxAgentCalls: 24 }, 1),
    "the 300-second query deadline was reached");
});
