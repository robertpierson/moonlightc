import type { ModelMessage } from "ai";
import { describe, expect, it } from "vitest";
import { answerRoom, contextSize, DEFAULT_RATIO, fitMessages, guessedBudget, isOverflow, learnRatio, rememberSize, requestFromError, shorten, sizeFromError, tokenRatio, tokensOf } from "./fit-context";

// A small simulated memory: 4,000 tokens, like a model on a PC with its memory nearly full.
const SIZE = 4000;
const BUDGET = SIZE - answerRoom(SIZE);
const big = (n: number, c = "x") => c.repeat(n);
const user = (text: string): ModelMessage => ({ role: "user", content: [{ type: "text", text }] });
const ai = (text: string): ModelMessage => ({ role: "assistant", content: [{ type: "text", text }] });
const call = (id: string): ModelMessage => ({ role: "assistant", content: [{ type: "tool-call", toolCallId: id, toolName: "read_page", input: { url: "https://example.com" } }] });
const result = (id: string, text: string): ModelMessage => ({ role: "tool", content: [{ type: "tool-result", toolCallId: id, toolName: "read_page", output: { type: "text", value: text } }] });
const text = (m: ModelMessage) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content));

describe("fitting what goes to a model on this PC", () => {
  it("leaves a chat that fits alone", () => {
    const msgs = [user("hi"), ai("hello")];
    expect(fitMessages(msgs, BUDGET)).toEqual({ messages: msgs, cut: false });
  });

  it("a chat already over the limit: the oldest turns go, the latest message stays whole, and the model is told", () => {
    const msgs = Array.from({ length: 30 }, (_, i) => (i % 2 ? ai(`answer ${i} ${big(900)}`) : user(`question ${i} ${big(300)}`)));
    msgs.push(user("make the website darker"));
    const { messages, cut } = fitMessages(msgs, BUDGET, 200);
    expect(cut).toBe(true);
    expect(tokensOf(messages)).toBeLessThanOrEqual(BUDGET - 200);
    expect(messages[0].role).toBe("user");
    expect(text(messages[0])).toMatch(/earlier messages? (was|were) left out to fit/);
    expect(text(messages.at(-1)!)).toContain("make the website darker");
  });

  it("web pages read in the middle of an answer shrink to fit, oldest first, and the calls keep their results", () => {
    const msgs = [user("improve my website"), call("a"), result("a", big(20_000, "a")), call("b"), result("b", big(20_000, "b")), call("c"), result("c", big(20_000, "c"))];
    const { messages, cut } = fitMessages(msgs, BUDGET, 300);
    expect(cut).toBe(true);
    expect(tokensOf(messages)).toBeLessThanOrEqual(BUDGET - 300);
    expect(messages).toHaveLength(msgs.length);
    expect(messages.filter((m) => m.role === "tool")).toHaveLength(3);
    expect(text(messages[2])).toMatch(/Cut here to fit the model's memory/);
    expect(text(messages[0])).toContain("improve my website");
  });

  it("older tool results shrink first, before anything in this turn", () => {
    const msgs = [user("read it"), call("a"), result("a", big(9000, "a")), ai("done"), user("now the next one"), call("b"), result("b", big(1500, "b"))];
    const { messages } = fitMessages(msgs, BUDGET, 0);
    expect(text(messages[2]).length).toBeLessThan(3000);
    expect(text(messages[6])).toContain(big(1500, "b"));
  });

  it("one message bigger than the whole memory keeps its start and end", () => {
    const file = `START ${big(40_000)} END`;
    const { messages } = fitMessages([user(file)], BUDGET);
    const t = text(messages[0]);
    expect(tokensOf(messages)).toBeLessThanOrEqual(BUDGET);
    expect(t).toContain("START");
    expect(t).toContain("END");
    expect(t).toMatch(/left out/);
  });

  it("shortens text to the letters asked for", () => {
    expect(shorten("abc", 10)).toBe("abc");
    const s = shorten(big(5000), 1000, true);
    expect(s.length).toBeLessThan(1100);
  });
});

describe("the model's memory", () => {
  it("is what Stjarna's engine says it started the model with", async () => {
    const f = (async (url: string) => ({ json: async () => (String(url).endsWith("/props") ? { default_generation_settings: { n_ctx: 16384 } } : {}) })) as unknown as typeof fetch;
    expect(await contextSize("engine", "ollama/qwen", f)).toBe(16384);
  });
  it("is what Ollama says for a running model", async () => {
    const f = (async () => ({ json: async () => ({ models: [{ name: "qwen:7b", context_length: 8192 }] }) })) as unknown as typeof fetch;
    expect(await contextSize("ollama", "qwen:7b", f)).toBe(8192);
  });
  it("falls back to what a refusal said, and then to the engine's usual size", async () => {
    const down = (async () => {
      throw new Error("not running");
    }) as unknown as typeof fetch;
    expect(await contextSize("engine", "m1", down)).toBe(16384);
    rememberSize("engine", "m2", 12000);
    expect(await contextSize("engine", "m2", down)).toBe(12000);
    expect(await contextSize("openai", "gpt", down)).toBeUndefined();
  });
  it("reads the size and the refusal from the engine's error", () => {
    const e = "This model returned an error (400): request (21439 tokens) exceeds the available context size (16384 tokens), try increasing it";
    expect(isOverflow(e)).toBe(true);
    expect(sizeFromError(e)).toBe(16384);
    expect(isOverflow("rate limited")).toBe(false);
  });

  it("reads how big the refused request really was", () => {
    expect(requestFromError("request (22403 tokens) exceeds the available context size (16384 tokens), try increasing it")).toBe(22403);
    expect(requestFromError("This model's maximum context length is 8192 tokens. However, you requested 9000 tokens")).toBe(9000);
    expect(requestFromError("rate limited")).toBeUndefined();
  });

  it("a model whose tokenizer counts far more than the guess still fits on the retry", () => {
    // Mr. Stark's case: after reading two web pages in one answer, the engine counted much more than the letters suggest.
    const big = (n: number) => "Qwen4 35B model card. ".repeat(Math.ceil(n / 22)).slice(0, n);
    const turn: ModelMessage[] = [
      { role: "user", content: "make it continuously better, you can look online" },
      { role: "assistant", content: [{ type: "tool-call", toolCallId: "a", toolName: "fetch_page", input: { url: "https://x" } }] },
      { role: "tool", content: [{ type: "tool-result", toolCallId: "a", toolName: "fetch_page", output: { type: "text", value: big(60_000) } }] },
      { role: "assistant", content: [{ type: "tool-call", toolCallId: "b", toolName: "fetch_page", input: { url: "https://y" } }] },
      { role: "tool", content: [{ type: "tool-result", toolCallId: "b", toolName: "fetch_page", output: { type: "text", value: big(60_000) } }] },
    ];
    const fixed = 3000;
    const realCount = (ms: ModelMessage[]) => Math.ceil((fixed + tokensOf(ms)) * 3.3); // the engine counts far more than the guess
    const send = () => {
      const out = fitMessages(turn, guessedBudget(16_384, tokenRatio("engine", "qwen-test")), fixed).messages;
      return { out, guessed: fixed + tokensOf(out), real: realCount(out) };
    };
    expect(tokenRatio("engine", "qwen-test")).toBe(DEFAULT_RATIO);
    const first = send();
    expect(first.real).toBeGreaterThan(16_384); // refused, like his screenshot
    learnRatio("engine", "qwen-test", first.real, first.guessed);
    const retry = send();
    expect(retry.real).toBeLessThanOrEqual(16_384 - answerRoom(16_384));
    expect(retry.out.at(-1)).toMatchObject({ role: "tool" }); // the newest page is still there, shortened
    // A guess is only ever made bigger.
    learnRatio("engine", "qwen-test", 100, 1000);
    expect(tokenRatio("engine", "qwen-test")).toBeGreaterThan(3.3);
  });
});
