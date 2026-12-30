import { describe, expect, it, vi } from "vitest";

vi.mock("./store", () => ({ getState: () => ({ connections: [], chats: [], projects: [] }), findModel: () => undefined }));
const level = vi.hoisted(() => ({ now: "risky" }));
vi.mock("./agent-level", () => ({ agentLevel: () => level.now }));
const { claudePermission, passing, splitQuestion, workPrompt } = await import("./hub-worker");

describe("a background job", () => {
  it("keeps a question it ends on apart from its result", () => {
    expect(splitQuestion("Here are 3 options.\n\nQUESTION: Which city are you in?")).toEqual({ result: "Here are 3 options.", question: "Which city are you in?" });
    expect(splitQuestion("All done.")).toEqual({ result: "All done." });
  });
  it("is asked to finish the work, with the person's replies since", () => {
    const p = workPrompt({ id: "1", text: "Car search", createdAt: 0, job: { brief: "3 cars under $15k", state: "waiting", log: [{ from: "moonc", text: "Which city?", at: 0 }, { from: "you", text: "Houston", at: 1 }] } });
    expect(p).toMatch(/The job: "Car search"/);
    expect(p).toMatch(/What they asked: 3 cars under \$15k/);
    expect(p).toMatch(/You asked: Which city\?\nThey said: Houston/);
    expect(p.split("\n").some((l) => /^\s*QUESTION:/.test(l))).toBe(false);
  });
  it("comes back as a plan to approve when the level is Plan first", () => {
    level.now = "plan";
    const first = workPrompt({ id: "1", text: "Car search", createdAt: 0, job: { brief: "3 cars", state: "waiting" } });
    expect(first).toMatch(/don't do the job yet/);
    expect(first).toMatch(/QUESTION: Should I go ahead with this plan\?/);
    const answered = workPrompt({ id: "1", text: "Car search", createdAt: 0, job: { brief: "3 cars", state: "waiting", log: [{ from: "you", text: "Yes go ahead", at: 1 }] } });
    expect(answered).toMatch(/If their latest answer approves your plan, do the work now/);
    level.now = "risky";
  });
  it("shows the lead what the helpers brought back, and stops handing out work after the last round", () => {
    const job = { brief: "3 cars", state: "working" as const, parts: [{ title: "Prices", brief: "b", state: "done" as const, result: "around $14k" }] };
    const p = workPrompt({ id: "1", text: "Car search", createdAt: 0, job });
    expect(p).toMatch(/### Prices\naround \$14k/);
    expect(p).toMatch(/hand out more work/);
    expect(workPrompt({ id: "1", text: "Car search", createdAt: 0, job: { ...job, rounds: 5 } })).not.toMatch(/hand out more work/);
  });
  it("tries again only when waiting can help", () => {
    expect(passing("Rate limit exceeded: free-models-per-min")).toBe(true);
    expect(passing("Failed to fetch")).toBe(true);
    expect(passing("Incorrect API key provided")).toBe(false);
  });
  it("lets Claude Code change things only on Auto, or after a yes to its plan", () => {
    const t = (text?: string, asked = "Should I go ahead with this plan?") => ({ id: "1", text: "x", createdAt: 0, job: { brief: "b", state: "waiting" as const, log: text ? [{ from: "moonc" as const, text: asked, at: 0 }, { from: "you" as const, text, at: 1 }] : [] } });
    expect(claudePermission(t("yes"))).toBe("plan"); // Ask before risky steps: it can't ask here, so it only looks
    level.now = "plan";
    expect(claudePermission(t())).toBe("plan");
    for (const no of ["no, change step 2", "ok but don't touch my files", "go back and redo step 2", "sure, which files?", "yes\nbut only step 1"]) expect(claudePermission(t(no))).toBe("plan");
    expect(claudePermission(t("yes", "Do you want prices on the page?"))).toBe("plan"); // a yes to something else
    for (const ok of ["Yes, go ahead", "ok", "Sounds good!"]) expect(claudePermission(t(ok))).toBe("auto");
    level.now = "auto";
    expect(claudePermission()).toBe("auto");
    level.now = "risky";
  });
});
