import { beforeEach, describe, expect, it, vi } from "vitest";

// Models downloaded with Ollama itself show up in the model menu, whatever their names look like.
let state = { connections: [] as { id: string; providerId: string; models: { id: string }[] }[] };
let writes = 0;
vi.mock("./store", () => ({
  getState: () => state,
  updateNow: (fn: (s: typeof state) => typeof state) => {
    writes++;
    state = fn(state);
  },
}));
let tags: string[] = [];
vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ models: tags.map((name) => ({ name, size: 1, modified_at: "" })) })));
const { syncOllamaConnection } = await import("./ollama");

describe("syncOllamaConnection", () => {
  beforeEach(() => {
    writes = 0;
  });
  it("adds models with a user prefix and a tag", async () => {
    tags = ["huihui_ai/qwen3-abliterated:8b", "llama3.2:latest"];
    await syncOllamaConnection();
    expect(state.connections[0].models.map((m) => m.id)).toEqual(tags);
  });
  it("writes nothing when the list hasn't changed", async () => {
    await syncOllamaConnection();
    expect(writes).toBe(0);
  });
  it("adds a new download to the existing entry", async () => {
    tags = [...tags, "qwen3:14b"];
    await syncOllamaConnection();
    expect(state.connections).toHaveLength(1);
    expect(state.connections[0].models.map((m) => m.id)).toContain("qwen3:14b");
  });
});
