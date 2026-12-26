import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, levelFor, refusal } from "../../extension/levels.js";

// The Chrome extension's gate: the same table as the PC's (safety.mjs) and the web app's.
test("tab steps at each level", () => {
  const row = (level) => [undefined, "send", "money", "delete", "install", "secret"].map((r) => decide(level, r));
  assert.deepEqual(row("ask"), ["ask", "ask", "ask", "ask", "ask", "ask"]);
  assert.deepEqual(row("risky"), ["run", "ask", "ask", "ask", "ask", "ask"]);
  assert.deepEqual(row("plan"), ["deny", "deny", "deny", "deny", "deny", "deny"]);
  assert.deepEqual(row("auto"), ["run", "run", "block", "block", "block", "block"]);
  assert.deepEqual(row("safe"), ["run", "deny", "deny", "deny", "deny", "deny"]);
  assert.deepEqual(row("bypass"), ["run", "run", "run", "run", "run", "run"]);
});

test("Bypass in the tab needs the extension's own yes", () => {
  assert.equal(levelFor("bypass", false), "risky");
  assert.equal(levelFor("bypass", true), "bypass");
  assert.equal(levelFor("other", true), "risky");
  assert.equal(refusal("block", "auto", "money").blocked, true);
});
