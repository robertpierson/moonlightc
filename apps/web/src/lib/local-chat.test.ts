import { describe, expect, it } from "vitest";
import { cleanMessages, cleanTools, noToolSupport, streamLocalChat } from "./local-chat";

const sse = (events: unknown[], status = 200) =>
  (async () =>
    new Response(new ReadableStream({
      start(c) {
        const enc = new TextEncoder();
        // Split mid-line to check the parser joins pieces.
        const text = events.map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`).join("");
        c.enqueue(enc.encode(text.slice(0, 17)));
        c.enqueue(enc.encode(text.slice(17)));
        c.close();
      },
    }), { status })) as unknown as typeof fetch;

describe("streamLocalChat", () => {
  it("streams words and joins tool calls sent in pieces", async () => {
    let words = "";
    const { toolCalls } = await streamLocalChat(
      "http://x/v1/chat/completions",
      { model: "m", messages: [] },
      (d) => (words += d),
      sse([
        { choices: [{ delta: { content: "Hel" } }] },
        { choices: [{ delta: { content: "lo" } }] },
        { choices: [{ delta: { tool_calls: [{ index: 0, id: "a", function: { name: "browser_click", arguments: '{"te' } }] } }] },
        { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'xt":"Go"}' } }] } }] },
        { choices: [{ delta: { tool_calls: [{ index: 1, function: { name: "browser_read", arguments: {} } }] } }] },
        "[DONE]",
      ]),
    );
    expect(words).toBe("Hello");
    expect(toolCalls[0]).toEqual({ id: "a", name: "browser_click", args: { text: "Go" } });
    expect(toolCalls[1]).toMatchObject({ name: "browser_read", args: {} });
    expect(toolCalls[1].id).toMatch(/^call_1_/);
  });

  it("passes the model's own error on, so 'does not support tools' can be spotted", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ error: { message: "model x does not support tools" } }), { status: 400 })) as unknown as typeof fetch;
    const e = await streamLocalChat("u", { model: "x", messages: [], tools: [] }, () => {}, fetchFn).catch((err: Error) => err);
    expect(noToolSupport((e as Error).message)).toBe(true);
  });

  it("sends tools only when there are some", async () => {
    const sent: string[] = [];
    const fetchFn = (async (_u: string, init: RequestInit) => (sent.push(String(init.body)), sse(["[DONE]"])("u"))) as unknown as typeof fetch;
    await streamLocalChat("u", { model: "x", messages: [], tools: [] }, () => {}, fetchFn);
    expect(JSON.parse(sent[0])).toEqual({ model: "x", messages: [], stream: true });
  });
});

describe("cleaning what another device sends", () => {
  it("keeps only real roles and tool definitions", () => {
    expect(cleanMessages([{ role: "user", content: "hi" }, { role: "hacker", content: "x" }, { role: "tool", tool_call_id: "a", content: 5 }])).toEqual([
      { role: "user", content: "hi" },
      { role: "tool", tool_call_id: "a", content: "5" },
    ]);
    expect(cleanTools([{ type: "function", function: { name: "browser_click", description: "d", parameters: { type: "object" } } }, { function: { name: "bad name!", parameters: {} } }])).toHaveLength(1);
  });
});
