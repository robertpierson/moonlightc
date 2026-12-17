import { describe, expect, it } from "vitest";
import { fitHistory } from "./on-device";

describe("fitHistory", () => {
  it("keeps the newest messages that fit the small model's window and starts on the person's turn", () => {
    const long = "x".repeat(5000);
    const msgs = [
      { role: "user", content: long },
      { role: "assistant", content: long },
      { role: "user", content: "short question" },
    ];
    const out = fitHistory(msgs);
    expect(out.at(-1)?.content).toBe("short question");
    expect(out[0].role).toBe("user");
    expect(out.reduce((n, m) => n + m.content.length, 0)).toBeLessThanOrEqual(9000);
  });

  it("trims one huge message to its end instead of dropping it", () => {
    const out = fitHistory([{ role: "user", content: "a".repeat(20000) + "END" }]);
    expect(out).toHaveLength(1);
    expect(out[0].content.endsWith("END")).toBe(true);
    expect(out[0].content.length).toBe(9000);
  });
});
