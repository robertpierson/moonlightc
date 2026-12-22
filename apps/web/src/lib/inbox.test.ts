import { describe, expect, it } from "vitest";
import { takeTasks } from "./inbox";

describe("takeTasks", () => {
  it("pulls TASK lines out of a reply", () => {
    const r = takeTasks("Sure, I'll remind you.\nTASK: call mom tomorrow 5pm\n- TASK: renew passport");
    expect(r.text).toBe("Sure, I'll remind you.");
    expect(r.tasks).toEqual(["call mom tomorrow 5pm", "renew passport"]);
  });
  it("leaves a normal reply alone", () => {
    expect(takeTasks("No tasks here.\nJust text.")).toEqual({ text: "No tasks here.\nJust text.", tasks: [] });
  });
});
