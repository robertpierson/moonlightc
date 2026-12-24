import assert from "node:assert/strict";
import test from "node:test";
import { startBrowserMcp } from "./browser-mcp.mjs";

test("browser tools answer only with the secret, and pass calls on", async () => {
  const calls = [];
  const s = await startBrowserMcp(async (name, args) => {
    calls.push([name, args]);
    if (args.text === "bad") throw new Error("No tab is shared.");
    return { clicked: "Say hi" };
  });
  const { url, headers } = s.config.mcpServers.moonlightc;
  const post = (body, h = headers) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) });
  try {
    assert.equal((await post({ id: 1, method: "tools/list" }, {})).status, 403);
    assert.equal((await post({ id: 1, method: "tools/list" }, { ...headers, Origin: "https://evil.example" })).status, 403);
    assert.equal((await post({ method: "notifications/initialized" })).status, 202);
    const list = await (await post({ id: 1, method: "tools/list" })).json();
    assert.ok(list.result.tools.some((t) => t.name === "browser_click"));
    const ok = await (await post({ id: 2, method: "tools/call", params: { name: "browser_click", arguments: { text: "Say hi" } } })).json();
    assert.match(ok.result.content[0].text, /Say hi/);
    const bad = await (await post({ id: 3, method: "tools/call", params: { name: "browser_click", arguments: { text: "bad" } } })).json();
    assert.equal(bad.result.isError, true);
    assert.ok((await (await post({ id: 4, method: "tools/call", params: { name: "run_anything" } })).json()).error);
    assert.equal(calls.length, 2);
  } finally {
    s.close();
  }
});
