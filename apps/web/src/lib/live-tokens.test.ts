import type { UIMessage, UIMessageChunk } from "ai";
import { beforeEach, expect, it, vi } from "vitest";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
const chats = [{ messages: [{ metadata: { usage: { inputTokens: 90, outputTokens: 10 } } }, { metadata: undefined }] }];
vi.mock("./store", () => ({ getState: () => ({ chats }) }));

const asked = [{ id: "1", role: "user", parts: [{ type: "text", text: "x".repeat(40) }] }] as UIMessage[];
const text = (n: number) => ({ type: "text-delta", id: "t", delta: "y".repeat(n) }) as UIMessageChunk;
const finish = (usage?: object) => ({ type: "finish", messageMetadata: usage && { usage } }) as UIMessageChunk;
const from = (chunks: UIMessageChunk[]) => new ReadableStream<UIMessageChunk>({ start: (c) => (chunks.forEach((x) => c.enqueue(x)), c.close()) });

let m: typeof import("./live-tokens");
beforeEach(async () => {
  kept.clear();
  vi.resetModules();
  m = await import("./live-tokens");
});

it("starts from the chats, goes up while a reply is written, and ends on the AI's own number", async () => {
  expect(m.tokensUsed()).toBe(100);
  const r = m.meterTokens(from([text(400), text(400), finish({ inputTokens: 1000, outputTokens: 220 })]), asked).getReader();
  await r.read();
  expect(m.tokensUsed()).toBeGreaterThanOrEqual(200);
  const got = [];
  for (let x = await r.read(); !x.done; x = await r.read()) got.push(x.value.type);
  expect(got).toEqual(["text-delta", "finish"]);
  expect(m.tokensUsed()).toBe(1320);
  expect(kept.get("moonc:tokens")).toBe("1320");
});

it("counts a stopped reply from its letters, once, and a refused one not at all", async () => {
  const r = m.meterTokens(new ReadableStream({ start: (c) => c.enqueue(text(400)) }), asked).getReader();
  await r.read();
  await r.cancel();
  expect(m.tokensUsed()).toBe(210);
  const broken = m.meterTokens(new ReadableStream({ start: (c) => c.error(new Error("no")) }), asked).getReader();
  await expect(broken.read()).rejects.toThrow("no");
  expect(m.tokensUsed()).toBe(210);
});

it("adds up replies written at the same time", async () => {
  const [a, b] = [1, 2].map(() => m.meterTokens(from([text(40), finish({ inputTokens: 5, outputTokens: 5 })]), asked).getReader());
  await Promise.all([a.read(), b.read()]);
  await Promise.all([a, b].map(async (r) => { while (!(await r.read()).done); }));
  expect(m.tokensUsed()).toBe(120);
});
