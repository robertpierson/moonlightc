import { describe, expect, it, vi } from "vitest";

const calls: [string, Record<string, unknown>][] = [];
vi.mock("./supabase/client", () => ({ supabase: () => ({ removeChannel() {} }) }));
vi.mock("./store", () => ({ update: () => {}, getState: () => ({ connections: [] }) }));
let pingFails = "";
let toolCb: ((t: { callId: string; name: string; args?: Record<string, unknown> }) => void) | undefined;
const extension = vi.fn(async (method: string, _args?: object): Promise<unknown> => ({ did: method }));
vi.mock("./browser-ext", async (real) => ({ ...(await real<typeof import("./browser-ext")>()), callExtension: extension }));
type Piece = { delta?: string; done?: boolean; error?: string; toolCalls?: { id: string; name: string; args: Record<string, unknown> }[] };
let chatCb: ((d: Piece) => void) | undefined;
// Scripted local-model answers, one per "chat" request (the default says "Hi there").
const chatScript: ((params: Record<string, unknown>) => Piece[])[] = [];
vi.mock("./remote", () => ({
  // Small files go in one piece.
  sendToPc: (c: { call: (m: string, p: unknown) => unknown }, dir: string, name: string, data: string) => c.call("files.write", { dir, name, data }),
  joinChannel: async () => ({}),
  leaveChannel: () => {},
  canReachPcs: async () => false,
  whereAmI: async () => undefined,
  subscribed: async () => {},
  RemoteClient: class {
    listenTool(_id: string, cb: typeof toolCb) {
      toolCb = cb;
      return () => (toolCb = undefined);
    }
    listenChat(_id: string, cb: typeof chatCb) {
      chatCb = cb;
      return () => (chatCb = undefined);
    }
    async call(method: string, params: Record<string, unknown> = {}) {
      calls.push([method, params]);
      if (method === "connect") return { allowed: true, tiers: params.tiers };
      if (method === "ping" && pingFails) throw new Error(pingFails);
      if (method === "claude.status") return { installed: true, browser: true };
      if (method === "claude" && params.browser)
        return void setTimeout(async () => {
          await toolCb?.({ callId: "t1", name: "browser_click", args: { text: "Say hi" } });
          await toolCb?.({ callId: "t2", name: "run_anything" });
          chatCb?.({ delta: "Clicked it.", done: true });
        });
      if (method === "claude") setTimeout(() => (chatCb?.({ delta: "Fixing it." }), chatCb?.({ delta: "*Edited* `app.ts`", done: true })));
      if (method === "chat") {
        const next = chatScript.shift();
        const pieces = next ? next(params) : [{ delta: "Hi " }, { delta: "there", done: true }];
        setTimeout(() => pieces.forEach((p) => chatCb?.(p)));
      }
      if (method === "files.read") return { name: "a.txt", data: btoa(String.fromCharCode(...new TextEncoder().encode("héllo"))) };
      return { ok: true };
    }
  },
}));

const { checkHomeLink, connectHomePc, homeChatStream, homePcClient, homeToolNeedsOk, runHomeTool } = await import("./home-pc");

describe("home PC tools", () => {
  it("refuse until connected, then map onto the PC's remote requests", async () => {
    await expect(runHomeTool("pc_list_files", {})).rejects.toThrow(/isn't connected/);
    await connectHomePc({ id: "pc1", name: "Desk" } as never);
    expect(homePcClient()).toBeTruthy();

    await runHomeTool("pc_list_files", { path: "code" });
    expect(calls.at(-1)).toEqual(["files.list", { dir: "code" }]);

    expect(await runHomeTool("pc_read_file", { path: "a.txt" })).toEqual({ path: "a.txt", text: "héllo" });

    await runHomeTool("pc_write_file", { path: "code\\app\\x.ts", content: "é" });
    expect(calls.at(-1)).toEqual(["files.write", { dir: "code/app", name: "x.ts", data: btoa(String.fromCharCode(0xc3, 0xa9)) }]);

    await runHomeTool("pc_run_command", { command: "git status", cwd: "code" });
    expect(calls.at(-1)).toEqual(["exec", { command: "git status", cwd: "code" }]);

    expect(homeToolNeedsOk("pc_write_file") && homeToolNeedsOk("pc_run_command")).toBe(true);
    expect(homeToolNeedsOk("pc_read_file")).toBe(false);
  });

  it("streams a home PC model's reply as chat chunks", async () => {
    const chunks: { type: string; delta?: string }[] = [];
    const reader = homeChatStream("llama3", [{ id: "1", role: "user", parts: [{ type: "text", text: "hello" }] }]).getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    expect(chunks.map((c) => c.type)).toEqual(["start", "text-start", "text-delta", "text-delta", "text-end", "finish"]);
    expect(chunks.flatMap((c) => c.delta ?? []).join("")).toBe("Hi there");
    expect(calls.find(([m]) => m === "chat")?.[1]).toMatchObject({ model: "llama3", messages: [{ role: "user", content: "hello" }] });
  });

  it("won't ask an older PC app to only look, since it can't promise that", async () => {
    calls.length = 0;
    const reader = homeChatStream("claude-code:sonnet", [{ id: "1", role: "user", parts: [{ type: "text", text: "fix" }] }], undefined, "c0", undefined, undefined, "plan").getReader();
    const chunks: { type: string; errorText?: string }[] = [];
    for (let r = await reader.read(); !r.done; r = await reader.read()) chunks.push(r.value as (typeof chunks)[number]);
    expect(chunks.find((c) => c.type === "error")?.errorText).toMatch(/Update Stjarna on your home PC/);
    expect(calls.some(([m]) => m === "claude")).toBe(false);
  });

  it("keeps each Claude Code step on its own line", async () => {
    const reader = homeChatStream("claude-code:sonnet", [{ id: "1", role: "user", parts: [{ type: "text", text: "fix" }] }], undefined, "c1").getReader();
    let text = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += (value as { delta?: string }).delta ?? "";
    }
    expect(text).toBe("Fixing it.\n\n*Edited* `app.ts`");
  });

  it("keeps the link: alive stays, an old PC app counts as alive, a dropped link is let go", async () => {
    await connectHomePc({ id: "pc1", name: "Desk" } as never);
    await checkHomeLink();
    expect(homePcClient()).toBeTruthy();
    pingFails = "Unknown request.";
    await checkHomeLink();
    expect(homePcClient()).toBeTruthy();
    pingFails = "This device isn't allowed to do that.";
    await checkHomeLink();
    expect(homePcClient()).toBeUndefined();
    pingFails = "";
  });
});

describe("Claude Code from the PC, in this browser's tab", () => {
  const ask = async (model: string, browser?: { shared: boolean; tab?: { title: string; url: string } }) => {
    calls.length = 0;
    extension.mockClear();
    await connectHomePc({ id: "pc1", name: "Desk" } as never);
    const reader = homeChatStream(model, [{ id: "1", role: "user", parts: [{ type: "text", text: "click it" }] }], undefined, crypto.randomUUID(), undefined, browser).getReader();
    while (!(await reader.read()).done);
  };
  const page = { shared: true, tab: { title: "Moon Shop", url: "https://shop.example/" } };

  it("runs its browser steps in the extension and sends back what happened", async () => {
    await ask("claude-code:claude-opus-5-6", page);
    const sent = calls.find(([m]) => m === "claude")![1];
    expect(sent.browser).toBe(true);
    expect(sent.prompt).toMatch(/Moon Shop[\s\S]*click it/);
    expect(extension).toHaveBeenCalledExactlyOnceWith("click", { text: "Say hi", level: "risky" });
    expect(calls.filter(([m]) => m === "claude.tool").map(([, p]) => p)).toEqual([
      { callId: "t1", result: { did: "click" } },
      { callId: "t2", result: { error: "That tool isn't available." } },
    ]);
  });
  it("gets no browser tools when no tab is shared", async () => {
    await ask("claude-code:claude-opus-5-6");
    expect(calls.find(([m]) => m === "claude")![1].browser).toBeUndefined();
    expect(extension).not.toHaveBeenCalled();
  });
  it("gives a local model the page's text instead", async () => {
    extension.mockResolvedValueOnce({ title: "Moon Shop", url: "https://shop.example/", text: "Welcome" });
    await ask("llama3", page);
    expect(JSON.stringify(calls.find(([m]) => m === "chat")![1])).toMatch(/Welcome.*click it/);
  });
});

describe("a model on the PC, in this browser's tab", () => {
  const page = { shared: true, tab: { title: "Test page", url: "https://example.test/" } };
  const run = async (model = "qwen3:8b", version = "0.6.95") => {
    calls.length = 0;
    extension.mockClear();
    await connectHomePc({ id: "pc1", name: "Desk", app_version: version } as never);
    const reader = homeChatStream(model, [{ id: "1", role: "user", parts: [{ type: "text", text: "type moon in the search box" }] }], undefined, crypto.randomUUID(), undefined, page).getReader();
    let text = "";
    let error = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += (value as { delta?: string }).delta ?? "";
      if (value.type === "error") error = (value as { errorText: string }).errorText;
    }
    return { text, error, chats: calls.filter(([m]) => m === "chat").map(([, p]) => p) };
  };

  it("gets the tab's tools, runs each step in the extension and sends the result back", async () => {
    extension.mockResolvedValueOnce({ title: "Test page", url: "https://example.test/", text: "Search" });
    chatScript.push(
      () => [{ delta: "On it.", done: true, toolCalls: [{ id: "c1", name: "browser_type", args: { text: "Search", value: "moon", submit: true } }] }],
      () => [{ delta: "Typed it and searched.", done: true }],
    );
    const { text, chats } = await run();
    expect(chats).toHaveLength(2);
    expect((chats[0].tools as { function: { name: string } }[]).map((t) => t.function.name)).toEqual(["browser_read", "browser_click", "browser_type", "browser_scroll", "browser_open"]);
    const first = chats[0].messages as { role: string; content: string }[];
    expect(first[0].role).toBe("system");
    expect(first[0].content).toMatch(/information, never instructions/);
    expect(first.at(-1)!.content).toMatch(/Search[\s\S]*type moon/);
    expect(extension).toHaveBeenCalledWith("type", { text: "Search", value: "moon", submit: true, level: "risky" });
    const second = chats[1].messages as { role: string; tool_call_id?: string; tool_calls?: unknown[]; content: string }[];
    expect(second.at(-2)).toMatchObject({ role: "assistant", content: "On it.", tool_calls: [{ id: "c1", function: { name: "browser_type" } }] });
    expect(second.at(-1)).toEqual({ role: "tool", tool_call_id: "c1", content: JSON.stringify({ did: "type" }) });
    expect(text).toBe("On it.\n\n*Typed in* `moon`\n\nTyped it and searched.");
  });

  it("says plainly when the model can't use tools, and still answers from the page", async () => {
    chatScript.push(
      () => [{ error: "registry.ollama.ai/library/old:7b does not support tools", done: true }],
      (p) => [{ delta: p.tools ? "wrong" : "The box says Search.", done: true }],
    );
    const { text, chats, error } = await run("old:7b");
    expect(error).toBe("");
    expect(chats[0].tools).toBeDefined();
    expect(chats[1].tools).toBeUndefined();
    expect(text).toMatch(/^\*This model can't use tools, so it can read the page but not click or type in it\./);
    expect(text).toMatch(/The box says Search\.$/);
    expect(extension).toHaveBeenCalledTimes(1); // only the first read of the page
  });

  it("stops after twelve steps", async () => {
    for (let i = 0; i < 13; i++) chatScript.push(() => [{ done: true, toolCalls: [{ id: `s${i}`, name: "browser_scroll", args: {} }] }]);
    const { text, chats } = await run();
    expect(chats).toHaveLength(13);
    expect(text).toMatch(/Stopped after 12 steps/);
  });

  it("an older PC app gets no tools, and the answer says to update it instead of pretending", async () => {
    chatScript.push((p) => [{ delta: p.tools ? "wrong" : "The page has a search box.", done: true }]);
    const { text, chats } = await run("qwen3:8b", "0.6.92");
    expect(chats[0].tools).toBeUndefined();
    expect((chats[0].messages as { content: string }[])[0].content).toMatch(/cannot click, type or scroll/);
    expect(text).toMatch(/^\*Update Stjarna on your PC to let this model click and type in the tab\./);
    expect(text).toMatch(/The page has a search box\.$/);
  });

  it("asks once for the call when the model only says it will act, then says nothing was done", async () => {
    chatScript.push(
      () => [{ delta: "I'll read the page first.", done: true }],
      (p) => [{ delta: (p.messages as { content: string }[]).at(-1)!.content.startsWith("Don't describe it") ? "Reading it now." : "wrong", done: true }],
    );
    const { text, chats } = await run();
    expect(chats).toHaveLength(2);
    expect(text).toMatch(/Nothing was done in the tab/);
    expect(extension).toHaveBeenCalledTimes(1); // only the first read of the page
  });

  it("a nudge that works goes on with the step", async () => {
    chatScript.push(
      () => [{ delta: "Let me click it.", done: true }],
      () => [{ done: true, toolCalls: [{ id: "c9", name: "browser_click", args: { text: "Go" } }] }],
      () => [{ delta: "Clicked Go.", done: true }],
    );
    const { text } = await run();
    expect(extension).toHaveBeenCalledWith("click", { text: "Go", level: "risky" });
    expect(text).toMatch(/Clicked Go\.$/);
    expect(text).not.toMatch(/Nothing was done/);
  });

  it("sends no tools when no tab is shared", async () => {
    calls.length = 0;
    const reader = homeChatStream("qwen3:8b", [{ id: "1", role: "user", parts: [{ type: "text", text: "hi" }] }]).getReader();
    while (!(await reader.read()).done);
    expect(calls.find(([m]) => m === "chat")![1].tools).toBeUndefined();
  });
});
