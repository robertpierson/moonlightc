import { describe, expect, it } from "vitest";
import { CLAUDE_CODE_MODELS, newestClaude, sameOrNewer } from "./claude-code-models";

describe("Claude models", () => {
  it("picks the newest of each family and never goes backwards", () => {
    expect(newestClaude([])).toEqual(CLAUDE_CODE_MODELS);
    const got = newestClaude(["anthropic/claude-opus-5.6:batch", "anthropic/claude-opus-6", "anthropic/claude-opus-5.10", "anthropic/claude-sonnet-5.5", "someone/claude-haiku-9", "anthropic/claude-haiku-5.10"]);
    expect(got).toEqual([{ id: "claude-opus-6", name: "Opus 6" }, CLAUDE_CODE_MODELS[1], { id: "claude-haiku-5-10", name: "Haiku 5.10" }]);
  });
  it("moves a chat from a replaced version to the newest of the same family", () => {
    const list = [{ id: "claude-code:claude-opus-5-6" }, { id: "claude-code:claude-sonnet-5-6" }, { id: "llama3" }];
    expect(sameOrNewer(list, "claude-code:claude-opus-5-5")?.id).toBe("claude-code:claude-opus-5-6");
    expect(sameOrNewer(list, "llama3")?.id).toBe("llama3");
    expect(sameOrNewer(list, "llama2")).toBeUndefined();
  });
});
