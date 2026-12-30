import { describe, expect, it } from "vitest";
import { EFFORTS, readEffort, thinkingOptions } from "./thinking";

const sent = (p: string, m: string) => EFFORTS.map((e) => thinkingOptions(p, m, e.id));

describe("effort levels", () => {
  it("does something different at every level, on every kind of model", () => {
    for (const [p, m] of [["anthropic", "claude-opus-5-6"], ["anthropic", "claude-sonnet-4-6"], ["anthropic", "claude-3-haiku-20240307"], ["claude-code", "claude-opus-5-6"], ["home-pc", "claude-code:claude-opus-5-6"], ["google", "gemini-3-pro-preview"], ["google", "gemini-2.5-flash"], ["google", "gemini-2.5-pro"], ["openai", "gpt-5"], ["openai", "gpt-4o"], ["ollama", "llama3.2"], ["", ""]])
      expect(new Set(sent(p, m).map((o) => JSON.stringify(o))).size, `${p} ${m}`).toBe(6);
  });
  it("only sends values each API takes", () => {
    expect(sent("anthropic", "claude-opus-5-6").map((o) => o.effort)).toEqual(["low", "low", "medium", "high", "xhigh", "max"]);
    expect(sent("anthropic", "claude-sonnet-4-6").map((o) => o.effort)).toEqual(["low", "low", "medium", "high", "high", "max"]);
    for (const m of ["gpt-5", "gpt-5.4", "gpt-6-sol", "o3"]) expect(sent("openai", m).map((o) => o.providerOptions?.openai.reasoningEffort)).toEqual(["low", "low", "medium", "high", "high", "high"]);
    for (const m of ["gpt-4o", "gpt-5-chat-latest", "gpt-5-pro"]) expect(thinkingOptions("openai", m, "high").providerOptions).toBeUndefined();
    expect(thinkingOptions("google", "gemini-3-pro-preview", "max").providerOptions).toEqual({ google: { thinkingConfig: { thinkingLevel: "high" } } });
    expect(thinkingOptions("google", "gemini-2.5-flash-lite", "min").providerOptions).toEqual({ google: { thinkingConfig: { thinkingBudget: 0 } } });
    expect(thinkingOptions("google", "gemini-2.5-flash", "max").providerOptions).toEqual({ google: { thinkingConfig: { thinkingBudget: 24576 } } });
  });
  it("leaves the model alone when nothing is chosen, and understands levels saved before", () => {
    expect(thinkingOptions("anthropic", "claude-sonnet-5-5")).toEqual({ noTemperature: true });
    expect(thinkingOptions("ollama", "llama3.2", "nonsense")).toEqual({ noTemperature: false });
    expect([readEffort("off"), readEffort("xhigh"), readEffort("default")]).toEqual(["min", "xhigh", undefined]);
  });
});
