import assert from "node:assert/strict";
import test from "node:test";
import { proof, startExtensionLink } from "./extension-link.mjs";

const ask = (l, path, body = {}, { key = l.key, client = "a" } = {}) =>
  fetch(`http://127.0.0.1:${l.port}/${path}`, { method: "POST", headers: { authorization: `Bearer ${key}`, "x-client": client }, body: JSON.stringify(body) });

test("the app proves it has the key, and only the key gets in", async () => {
  const l = await startExtensionLink();
  try {
    assert.equal(await fetch(`http://127.0.0.1:${l.port}/hello?n=abc`).then((r) => r.text()), proof(l.key, "abc"));
    assert.equal((await ask(l, "next", {}, { key: "wrong" })).status, 403);
    assert.equal((await fetch(`http://127.0.0.1:${l.port}/next`, { method: "POST" })).status, 403);
    assert.equal(l.version(), "");
    await assert.rejects(l.call("tabs"), /isn't connected/);
  } finally {
    l.close();
  }
});

test("a call reaches the extension and its answer comes back", async () => {
  const seen = [];
  const l = await startExtensionLink({ onChange: (v) => seen.push(v), goneMs: 60 });
  try {
    const next = ask(l, "next", { version: "1.2" });
    while (!l.version()) await new Promise((r) => setTimeout(r, 5));
    assert.equal((await ask(l, "next", {}, { client: "b" })).status, 409, "a second browser waits its turn");
    await assert.rejects(l.call("begin"), /Unknown request/, "the side panel's own requests stay in the side panel");
    const read = l.call("read", { tabId: 3 });
    const [job] = await (await next).json();
    assert.deepEqual({ method: job.method, params: job.params }, { method: "read", params: { tabId: 3 } });
    await ask(l, "done", { id: job.id, result: { text: "hi" } });
    assert.deepEqual(await read, { text: "hi" });

    const again = ask(l, "next");
    const bad = assert.rejects(l.call("click", { text: "Pay" }), /No tab is shared/);
    const [second] = await (await again).json();
    await ask(l, "done", { id: second.id, error: "No tab is shared." });
    await bad;

    await new Promise((r) => setTimeout(r, 150));
    assert.deepEqual(seen, ["1.2", ""], "closing the browser turns it off");
  } finally {
    l.close();
  }
});
