import { describe, expect, it, vi } from "vitest";

vi.mock("./store", () => ({ getState: () => ({ connections: [], chats: [], projects: [] }), findModel: () => undefined }));
const { splitQuestion, workPrompt } = await import("./hub-worker");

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
});
