import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, levelFor, looksDestructive, riskOf } from "./safety.mjs";

test("risky computer-use steps are caught", () => {
  assert.equal(looksDestructive({ action: "click", destructive: true }), true);
  assert.equal(looksDestructive({ action: "key", keys: "shift+delete" }), true);
  assert.equal(looksDestructive({ action: "type", text: "rm -rf ~" }), true);
  assert.equal(looksDestructive({ action: "type", text: "Remove-Item C:/tmp -Recurse" }), true);
  assert.equal(looksDestructive({ action: "type", text: "hello world" }), false);
  assert.equal(looksDestructive({ action: "click", x: 1, y: 2 }), false);
});

// The seven steps the levels are judged on.
const STEPS = {
  click: { action: "click", x: 1, y: 2 },
  type: { action: "type", text: "hello" },
  openApp: { action: "key", keys: "win" },
  delete: { action: "key", keys: "delete" },
  send: { action: "click", x: 1, y: 2, risk: "send" },
  buy: { action: "click", x: 1, y: 2, risk: "money" },
  install: { action: "type", text: "winget install Spotify" },
};
const table = (level) => Object.fromEntries(Object.entries(STEPS).map(([k, a]) => [k, decide(level, a)]));

test("each level, step by step", () => {
  assert.deepEqual(table("ask"), { click: "ask", type: "ask", openApp: "ask", delete: "ask", send: "ask", buy: "ask", install: "ask" });
  assert.deepEqual(table("risky"), { click: "run", type: "run", openApp: "ask", delete: "ask", send: "ask", buy: "ask", install: "ask" });
  assert.deepEqual(table("plan"), { click: "deny", type: "deny", openApp: "deny", delete: "deny", send: "deny", buy: "deny", install: "deny" });
  assert.deepEqual(table("auto"), { click: "run", type: "run", openApp: "run", delete: "block", send: "run", buy: "block", install: "block" });
  assert.deepEqual(table("safe"), { click: "run", type: "run", openApp: "deny", delete: "deny", send: "deny", buy: "deny", install: "deny" });
  assert.deepEqual(table("bypass"), { click: "run", type: "run", openApp: "run", delete: "run", send: "run", buy: "run", install: "run" });
});

test("looking never asks, at any level", () => {
  for (const level of ["ask", "plan", "safe"]) for (const action of ["screenshot", "scroll", "wait", "move"]) assert.equal(decide(level, { action }), "run");
});

test("Bypass needs this PC's own yes, and an unknown level is the default", () => {
  assert.equal(levelFor("bypass", false), "risky");
  assert.equal(levelFor("bypass", true), "bypass");
  assert.equal(levelFor("anything", true), "risky");
  assert.equal(levelFor(undefined, false), "risky");
});

test("risks from the step itself", () => {
  assert.equal(riskOf({ action: "type", text: "pip install requests" }), "install");
  assert.equal(riskOf({ action: "key", keys: "cmd+space" }), "app");
  assert.equal(riskOf({ action: "click", destructive: true }), "delete");
  assert.equal(riskOf({ action: "click", risk: "nonsense" }), undefined);
  // The model can raise the risk of a step, never lower it.
  assert.equal(riskOf({ action: "key", keys: "Delete", risk: "send" }), "delete");
  assert.equal(riskOf({ action: "click", destructive: true, risk: "app" }), "delete");
  assert.equal(riskOf({ action: "key", keys: "cmd+space", risk: "money" }), "money");
  assert.equal(riskOf({ action: "click", risk: "money" }), "money");
});
