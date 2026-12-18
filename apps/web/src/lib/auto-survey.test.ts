import { describe, expect, it } from "vitest";
import { suggestPicks } from "./auto-survey";

const models = [
  { id: "claude-opus-4-1", name: "Claude Opus 4.1", connectionId: "a" },
  { id: "claude-sonnet-4-5", name: "Claude Sonnet 4.5", connectionId: "a" },
  { id: "claude-haiku-4-5", name: "Claude Haiku 4.5", connectionId: "a" },
  { id: "qwen2.5-coder:7b", name: "qwen2.5-coder:7b", connectionId: "o", local: true },
];

describe("auto model survey", () => {
  it("matches the goal and keeps quick answers fast", () => {
    expect(suggestPicks(models, "quality", false).everyday?.modelId).toBe("claude-opus-4-1");
    expect(suggestPicks(models, "cheap", false).everyday?.modelId).not.toBe("claude-opus-4-1");
    expect(suggestPicks(models, "balanced", false).quick?.modelId).toBe("claude-haiku-4-5");
    expect(suggestPicks(models, "quality", false).thinking?.modelId).toBe("claude-opus-4-1");
    expect(suggestPicks(models, "cheap", true).coding?.modelId).toBe("qwen2.5-coder:7b");
    expect(suggestPicks(models, "balanced", false).vision?.connectionId).toBe("a");
    expect(suggestPicks([], "balanced", false)).toEqual({});
  });
});
