import { describe, expect, it, vi } from "vitest";

const calls: [string, Record<string, unknown>][] = [];
vi.mock("./supabase/client", () => ({ supabase: () => ({ removeChannel() {} }) }));
vi.mock("./store", () => ({ update: () => {}, getState: () => ({ connections: [] }) }));
let pingFails = "";
let toolCb: ((t: { callId: string; name: string; args?: Record<string, unknown> }) => void) | undefined;
const extension = vi.fn(async (method: string, _args?: object): Promise<unknown> => ({ did: method }));
vi.mock("./browser-ext", async (real) => ({ ...(await real<typeof import("./browser-ext")>()), callExtension: extension }));
let chatCb: ((d: { delta?: string; done?: boolean }) => void) | undefined;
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
      if (method === "chat") setTimeout(() => (chatCb?.({ delta: "Hi " }), chatCb?.({ delta: "there", done: true })));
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
    expect(extension).toHaveBeenCalledExactlyOnceWith("click", { text: "Say hi" });
    expect(calls.filter(([m]) => m === "claude.tool").map(([, p]) => p)).toEqual([
      { callId: "t1", result: { did: "click" } },
      { callId: "t2", result: { error: "No tab is shared." } },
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
