import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Chat, State } from "./store";

// Two copies of the store share one storage, like two windows do. A save in one reaches the other only when
// `deliver` runs, so tests can put both saves in the same moment.
const disk = new Map<string, string>();
let handlers: ((e: { key: string }) => void)[][] = [];

async function openWindow() {
  vi.resetModules();
  const own: (typeof handlers)[number] = [];
  handlers.push(own);
  vi.stubGlobal("addEventListener", (type: string, fn: (e: { key: string }) => void) => type === "storage" && own.push(fn));
  return import("./store");
}
const deliver = (i: number) => handlers[i].forEach((fn) => fn({ key: "moonc:v1" }));
const saved = () => JSON.parse(disk.get("moonc:v1")!) as State;
const chat = (id: string, updatedAt: number, text = "hi") => ({ id, title: id, updatedAt, messages: [{ id: "m", role: "user", parts: [{ type: "text", text }] }] }) as unknown as Chat;

beforeEach(() => {
  disk.clear();
  handlers = [];
  vi.stubGlobal("window", {});
  vi.stubGlobal("dispatchEvent", () => true);
  vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) });
});

describe("two windows open", () => {
  it("keeps both chats when both save in the same moment", async () => {
    const a = await openWindow();
    const b = await openWindow();
    a.getState();
    b.getState();
    a.saveChat(chat("claude", Date.now()));
    b.saveChat(chat("local", Date.now())); // b hasn't heard of a's save, so it writes over it
    expect(saved().chats.map((c) => c.id)).toEqual(["local"]);
    deliver(0);
    deliver(1);
    for (const s of [a.getState(), b.getState(), saved()]) expect(s.chats.map((c) => c.id).sort()).toEqual(["claude", "local"]);
  });

  it("a stale copy of a chat never replaces a newer answer", async () => {
    const a = await openWindow();
    a.saveChat(chat("one", 1));
    const b = await openWindow();
    b.getState();
    a.saveChat(chat("one", Date.now(), "the whole answer"));
    b.saveChat(chat("two", Date.now()));
    deliver(0);
    expect(JSON.stringify(saved().chats.find((c) => c.id === "one"))).toContain("the whole answer");
  });

  it("a chat put in the Trash in the other window stays there", async () => {
    const a = await openWindow();
    a.saveChat(chat("one", Date.now()));
    const b = await openWindow();
    b.trashChat("one");
    deliver(0);
    expect(a.getState().chats).toEqual([]);
    expect(saved().chats).toEqual([]);
  });

  it("each window keeps its own model and its unsaved Settings edits", async () => {
    const a = await openWindow();
    const b = await openWindow();
    a.update((s) => ({ ...s, lastModel: { connectionId: "claude-code", modelId: "sonnet" } }));
    b.getState();
    b.update((s) => ({ ...s, lastModel: { connectionId: "ollama-local", modelId: "qwen" } }));
    deliver(0);
    expect(a.getState().lastModel?.modelId).toBe("sonnet");
    a.beginEditing();
    a.update((s) => ({ ...s, webTools: true }));
    b.saveChat(chat("busy", Date.now()));
    deliver(0);
    expect(a.getState().webTools).toBe(true);
    expect(a.hasUnsavedChanges()).toBe(true);
    expect(saved().webTools).toBeUndefined();
    expect(a.getState().chats.map((c) => c.id)).toEqual(["busy"]);
  });

  it("two PC windows don't keep answering each other's saves, and keys stay out of storage", async () => {
    const keys = new Map([["key:c1", "sk-secret"]]);
    vi.stubGlobal("window", { moonc: { secrets: { get: async (k: string) => keys.get(k) ?? null, set: async (k: string, v: string | null) => void (v ? keys.set(k, v) : keys.delete(k)) } } });
    vi.stubGlobal("moonc", undefined);
    disk.set("moonc:v1", JSON.stringify({ connections: [{ id: "c1", providerId: "openai", label: "OpenAI", apiKey: "", models: [] }], chats: [], favorites: [], modes: [] }));
    const a = await openWindow();
    a.getState();
    await new Promise((r) => setTimeout(r, 20));
    expect(a.getState().connections[0].apiKey).toBe("sk-secret");
    const before = disk.get("moonc:v1");
    const writes = vi.spyOn(localStorage, "setItem");
    deliver(0);
    expect(a.getState().connections[0].apiKey).toBe("sk-secret"); // no gap while the keychain answers
    await new Promise((r) => setTimeout(r, 20));
    expect(writes).not.toHaveBeenCalled();
    expect(before).not.toContain("sk-secret");
  });
});
