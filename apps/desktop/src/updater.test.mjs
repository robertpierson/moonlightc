import assert from "node:assert/strict";
import test from "node:test";

test("version compare", async () => {
  const { newer } = await import("./updater-core.mjs");
  assert.equal(newer("0.6.81", "0.6.80"), true);
  assert.equal(newer("v0.7.0", "0.6.99"), true);
  assert.equal(newer("0.6.80", "0.6.80"), false);
  assert.equal(newer("0.6.9", "0.6.10"), false);
});
