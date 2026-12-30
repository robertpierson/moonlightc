import { describe, expect, it } from "vitest";
import { promises, takeTasks } from "./inbox";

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

describe("the agent's jobs", () => {
  it("pulls JOB lines out of a reply, title and brief", async () => {
    const { takeJobs } = await import("./inbox");
    const r = takeJobs("On it, I'll find a few.\nJOB: Used cars under $15k :: Find 3 used cars under $15k near Houston, low miles\n**JOB:** Thank-you note");
    expect(r.text).toBe("On it, I'll find a few.");
    expect(r.jobs).toEqual([
      { title: "Used cars under $15k", brief: "Find 3 used cars under $15k near Houston, low miles" },
      { title: "Thank-you note", brief: "Thank-you note" },
    ]);
  });
  it("tells the agent its jobs and how to start one, with no JOB line of its own", async () => {
    const { agentPrompt } = await import("./inbox");
    const p = agentPrompt([{ id: "1", text: "Car search", createdAt: 0, job: { brief: "b", state: "working" } }, { id: "2", text: "Call mom", createdAt: 0 }], new Date(2026, 11, 26, 9));
    expect(p).toMatch(/"Car search" \(working on it\)/);
    expect(p).toMatch(/Their list: Call mom/);
    expect(p.split("\n").some((l) => /^\s*(JOB|TASK):/.test(l))).toBe(false);
  });
});

describe("repeating jobs from a reply", () => {
  it("pulls REPEAT lines out", async () => {
    const { takeRepeats } = await import("./inbox");
    expect(takeRepeats("Sure.\nREPEAT: every weekday at 8am :: AI news :: Summarize the day's AI news in 5 bullets")).toEqual({
      text: "Sure.",
      repeats: [{ when: "every weekday at 8am", title: "AI news", brief: "Summarize the day's AI news in 5 bullets" }],
    });
  });
});

describe("memory from a reply", () => {
  it("pulls REMEMBER lines out", async () => {
    const { takeRemember, agentPrompt } = await import("./inbox");
    expect(takeRemember("Noted.\nREMEMBER: prefers aisle seats")).toEqual({ text: "Noted.", facts: ["prefers aisle seats"] });
    const p = agentPrompt([], new Date(2026, 11, 26), undefined, { memories: ["lives in Houston"], channel: "Move", memoryOn: true });
    expect(p).toMatch(/chat is called "Move"/);
    expect(p).toMatch(/What you know about them .*lives in Houston/);
    expect(p).toMatch(/REMEMBER:/);
    expect(agentPrompt([], new Date(2026, 11, 26))).not.toMatch(/REMEMBER:/);
  });
});

describe("texting", () => {
  it("sends a short reply as separate texts, and keeps lists and code in one", async () => {
    const { bubbles } = await import("./inbox");
    expect(bubbles("On it.\n\nGive me ten minutes.")).toEqual(["On it.", "Give me ten minutes."]);
    expect(bubbles("Here:\n\n- one\n- two")).toHaveLength(1);
    expect(bubbles("Use this:\n\n```js\nlet a;\n\nlet b;\n```")).toHaveLength(1);
  });
});

describe("a promise", () => {
  it("is noticed, so work it promised really starts", () => {
    for (const t of ["I'm on it.", "I\u2019m on it, let's get this listed.", "I'll find you three."]) expect(promises(t)).toBe(true);
    for (const t of ["Fair enough, hang onto it.", "It comes with a stand."]) expect(promises(t)).toBe(false);
  });
});
