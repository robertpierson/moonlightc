import { describe, expect, it } from "vitest";
import { fitHistory, ON_DEVICE_MODELS, pickStarter, tooBig } from "./on-device";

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

describe("pickStarter", () => {
  const smallest = ON_DEVICE_MODELS[2].id;
  const big = ON_DEVICE_MODELS[0].id;
  it("gives phones the smallest model", () => {
    expect(pickStarter({ coarse: true, width: 412, memoryGB: 8 }).id).toBe(smallest);
  });
  it("gives low-memory computers the smallest model", () => {
    expect(pickStarter({ coarse: false, width: 1440, memoryGB: 4 }).id).toBe(smallest);
  });
  it("gives other computers and big tablets the 1B model", () => {
    expect(pickStarter({ coarse: false, width: 1440, memoryGB: 8 }).id).toBe(big);
    expect(pickStarter({ coarse: false, width: 1440 }).id).toBe(big);
    expect(pickStarter({ coarse: true, width: 1024, memoryGB: 8 }).id).toBe(big);
  });
});

describe("tooBig", () => {
  it("spots out-of-memory errors and leaves others alone", () => {
    expect(tooBig("GPUDevice was lost")).toBe(true);
    expect(tooBig("Failed to allocate buffer")).toBe(true);
    expect(tooBig("Failed to fetch")).toBe(false);
  });
});
