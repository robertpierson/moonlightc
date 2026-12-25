import { describe, expect, it, vi } from "vitest";

// The home PC's own model list wins over the one saved with the device, and new downloads show up while linked.
let conns: { id: string; models: { id: string }[]; addedAt: number }[] = [];
let onPc = ["llama3.2:3b"];
vi.mock("./supabase/client", () => ({ supabase: () => ({ removeChannel() {} }) }));
vi.mock("./store", () => ({
  getState: () => ({ connections: conns }),
  update: (fn: (s: { connections: typeof conns }) => { connections: typeof conns }) => void (conns = fn({ connections: conns }).connections),
}));
vi.mock("./remote", () => ({
  joinChannel: async () => ({}),
  leaveChannel: () => {},
  canReachPcs: async () => false,
  whereAmI: async () => undefined,
  subscribed: async () => {},
  sendToPc: async () => {},
  RemoteClient: class {
    async call(method: string, params: Record<string, unknown> = {}) {
      if (method === "connect") return { allowed: true, tiers: params.tiers };
      if (method === "claude.status") return { installed: false };
      if (method === "models") return { models: onPc };
      return { ok: true };
    }
  },
}));
vi.mock("./claude-code-models", () => ({ fetchClaudeModels: async () => [] }));

const { checkHomeLink, connectHomePc } = await import("./home-pc");
const ids = () => conns.find((c) => c.id === "home-pc")?.models.map((m) => m.id);

describe("home PC models", () => {
  it("lists what the PC has now, not the older saved list", async () => {
    onPc = ["llama3.2:3b", "huihui_ai/qwen3-abliterated:8b"];
    await connectHomePc({ id: "pc1", name: "Desk", local_models: ["llama3.2:3b"] } as never, ["chat"], true);
    expect(ids()).toEqual(["llama3.2:3b", "huihui_ai/qwen3-abliterated:8b"]);
  });

  it("picks up a model downloaded while linked, and drops a deleted one", async () => {
    onPc = ["huihui_ai/qwen3-abliterated:8b", "gemma3:4b"];
    await checkHomeLink();
    expect(ids()).toEqual(["huihui_ai/qwen3-abliterated:8b", "gemma3:4b"]);
  });
});
