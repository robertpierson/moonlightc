import { describe, expect, it, vi } from "vitest";

type Ref = { connectionId: string; modelId: string };
type Conn = { id: string; providerId: string; models: { id: string; name: string }[] };
const app = vi.hoisted(() => {
  const start = () => ({ connections: [{ id: "c", providerId: "openai", models: [{ id: "m", name: "M" }] }] as Conn[], chats: [], projects: [] }) as Record<string, unknown> & { connections: Conn[] };
  return { start, state: start() };
});
vi.mock("./store", () => ({
  getState: () => app.state,
  findModel: (r?: Ref) => {
    const conn = app.state.connections.find((c) => c.id === r?.connectionId);
    const model = conn?.models.find((m) => m.id === r?.modelId);
    return conn && model ? { conn, model } : undefined;
  },
}));
const level = vi.hoisted(() => ({ now: "risky" }));
vi.mock("./agent-level", () => ({ agentLevel: () => level.now }));
const asks = vi.hoisted(() => ({ seen: [] as { text: string; permission?: string }[], answers: [] as string[], down: [] as string[] }));
vi.mock("./ask", () => ({
  askModel: async (m: { conn: { id: string } }, turns: { text: string }[], _c: string, _s: unknown, _o: unknown, _w: boolean, permission?: string) => {
    asks.seen.push({ text: turns[0].text, permission });
    if (asks.down.includes(m.conn.id)) throw new Error("Incorrect API key provided");
    return asks.answers.shift() ?? "Finished.";
  },
}));
const mem = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
for (const [k, v] of Object.entries({ window: globalThis, addEventListener: vi.fn(), dispatchEvent: vi.fn() })) vi.stubGlobal(k, v);
const { readHubTasks, writeHubTasks } = await import("./hub-tasks");
const { kindOf, workerModel, workOn, approves, claudePermission, passing, splitQuestion, workPrompt } = await import("./hub-worker");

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
    const answered = workPrompt({ id: "1", text: "Car search", createdAt: 0, job: { brief: "3 cars", state: "waiting", approved: true, log: [{ from: "you", text: "Yes go ahead", at: 1 }] } });
    // Run again later, the old yes doesn't count: it plans and asks again.
    expect(workPrompt({ id: "1", text: "Car search", createdAt: 0, job: { brief: "3 cars", state: "waiting", log: [{ from: "you", text: "Yes go ahead", at: 1 }] } })).toMatch(/don't do the job yet/);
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
    const job = (approved?: boolean) => ({ id: "1", text: "x", createdAt: 0, job: { brief: "b", state: "waiting" as const, approved } });
    expect(claudePermission(job(true))).toBe("plan"); // Ask before risky steps: it can't ask here, so it only looks
    level.now = "plan";
    expect(claudePermission(job())).toBe("plan");
    expect(claudePermission(job(true))).toBe("auto");
    level.now = "auto";
    expect(claudePermission()).toBe("auto");
    level.now = "risky";
    const asked = { brief: "b", state: "needs_you" as const, question: "Should I go ahead with this plan?" };
    for (const no of [undefined, "no, change step 2", "ok but don't touch my files", "go back and redo step 2", "sure, which files?", "yes\nbut only step 1"]) expect(approves(asked, no)).toBe(false);
    for (const ok of ["Yes, go ahead", "ok", "Sounds good!"]) expect(approves(asked, ok)).toBe(true);
    expect(approves({ ...asked, question: "Do you want prices on the page?" }, "yes")).toBe(false); // a yes to something else
    expect(approves({ ...asked, state: "done" }, "yes")).toBe(false); // the plan already ran
  });
  it("on Plan first, hands out nothing before the yes, and drops pieces from before it", async () => {
    level.now = "plan";
    const old = { title: "Old piece", brief: "delete things", state: "waiting" as const };
    writeHubTasks([{ id: "p1", text: "Trip", createdAt: 0, job: { brief: "plan a trip", state: "waiting" } }]);
    asks.seen = [];
    asks.answers = ["PART: Flights :: find flights\nPART: Hotel :: find a hotel"];
    const now = () => readHubTasks().find((t) => t.id === "p1")!;
    workOn("p1");
    await vi.waitFor(() => expect(now().job?.state).toBe("needs_you"));
    expect(asks.seen).toHaveLength(1); // no helper ran
    expect(asks.seen[0].permission).toBe("plan");
    expect(now().result).toMatch(/1\. \*\*Flights\*\*: find flights/);
    writeHubTasks(readHubTasks().map((t) => ({ ...t, job: { ...t.job!, parts: [old] } })));
    workOn("p1", "yes");
    await vi.waitFor(() => expect(now().job?.state).toBe("done"));
    expect(asks.seen[1].permission).toBe("auto");
    expect(asks.seen.some((a) => a.text.includes("delete things"))).toBe(false);
    // Run again: the old yes is gone.
    workOn("p1");
    await vi.waitFor(() => expect(asks.seen).toHaveLength(3));
    expect(asks.seen[2].permission).toBe("plan");
    level.now = "risky";
  });
});

describe("Orbit's router", () => {
  const anthropic = { id: "a", providerId: "anthropic", models: [{ id: "claude-opus-4-1", name: "Claude Opus 4.1" }, { id: "claude-haiku-4-5", name: "Claude Haiku 4.5" }] };
  const openai = { id: "o", providerId: "openai", models: [{ id: "gpt-5", name: "GPT-5" }] };
  const ollama = { id: "l", providerId: "ollama", models: [{ id: "llama3.2:3b", name: "llama3.2:3b" }] };
  const code = { id: "cc", providerId: "claude-code", models: [{ id: "opus", name: "Opus" }] };
  const set = (s: object) => (app.state = { ...app.start(), ...s });

  it("sends each kind of work to the model that suits it", () => {
    set({ connections: [anthropic] });
    expect(workerModel("thinking")?.id).toBe("claude-opus-4-1");
    expect(workerModel("quick")?.id).toBe("claude-haiku-4-5");
    expect(kindOf("fix this python bug")).toBe("coding");
    expect(kindOf("find me a car")).toBe("everyday"); // short, but not a small job
    expect(kindOf("what is this", true)).toBe("vision");
  });
  it("follows your own picks, and a model you choose for Orbit wins over everything", () => {
    set({ connections: [anthropic, openai], autoPicks: { coding: { connectionId: "o", modelId: "gpt-5" } } });
    expect(workerModel("coding")?.id).toBe("gpt-5");
    set({ connections: [anthropic, openai], hubModel: { connectionId: "a", modelId: "claude-haiku-4-5" } });
    expect(workerModel("thinking")?.id).toBe("claude-haiku-4-5");
    expect(workerModel("thinking", ["a"])).toBeUndefined();
  });
  it("never picks Claude Code by itself, and keeps to this PC when your setup says so", () => {
    set({ connections: [code], autoPicks: { everyday: { connectionId: "cc", modelId: "opus" } } });
    expect(workerModel()).toBeUndefined();
    set({ connections: [anthropic, ollama], distroId: "offline" });
    expect(workerModel("thinking")?.conn.id).toBe("l");
    expect(workerModel("thinking", ["l"])).toBeUndefined();
  });
  it("lets another AI take over when one can't answer, and says who did the work", async () => {
    set({ connections: [anthropic, openai] });
    asks.down.push(workerModel()!.conn.id);
    const other = asks.down[0] === "a" ? "o" : "a";
    writeHubTasks([{ id: "r", text: "Write a poem", createdAt: 0, job: { brief: "short", state: "waiting" } }]);
    workOn("r");
    await vi.waitFor(() => expect(readHubTasks()[0].result).toBe("Finished."));
    expect((other === "o" ? openai : anthropic).models.map((m) => m.name)).toContain(readHubTasks()[0].by);
    asks.down.length = 0;
    app.state = app.start();
  });
});
