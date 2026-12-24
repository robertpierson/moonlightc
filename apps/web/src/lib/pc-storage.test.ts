import type { RealtimeChannel } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { MooncBridge } from "./desktop";
import { bytes, downloadFile, fromBase64, SLOW_MAX, StorageLink, toBase64, uploadFile } from "./pc-storage";
import { acceptHandshake, startHandshake } from "./storage-crypto";
import { RemoteClient, type Req } from "./remote";
import { createHostHandler } from "./remote-host";

vi.mock("./supabase/client", () => ({
  supabase: () => ({ rpc: async () => ({ data: 1 }), auth: { getUser: async () => ({ data: { user: { id: "me" } } }) } }),
}));

const mem = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; CrOS x86_64) Chrome/140" });

/** A channel shared by the PC and one Chromebook, in memory. */
function wire() {
  const traffic: string[] = [];
  const handlers: { side: string; event: string; fn: (m: { payload: unknown }) => void }[] = [];
  const make = (side: string) =>
    ({
      on: (_t: string, f: { event: string }, fn: (m: { payload: unknown }) => void) => void handlers.push({ side, event: f.event, fn }),
      send: ({ event, payload }: { event: string; payload: unknown }) => {
        const text = JSON.stringify(payload);
        traffic.push(text);
        const copy = JSON.parse(text); // like the network: only JSON gets through
        for (const h of handlers) if (h.side !== side && h.event === event) queueMicrotask(() => h.fn({ payload: copy }));
        return Promise.resolve("ok");
      },
    }) as unknown as RealtimeChannel;
  return { pc: make("pc"), book: make("book"), traffic };
}

/** The PC: a fake desktop bridge whose storage keeps files in memory, with the same session rule as storage.mjs. */
function pc() {
  const sessions = new Map<string, string[]>();
  const files = new Map<string, Uint8Array>();
  const uploads = new Map<string, { path: string; data: Uint8Array; got: number }>();
  const asked: string[][] = [];
  const need = (id: string) => {
    if (!sessions.get(id)?.includes("storage")) throw new Error("Not connected to this PC's storage.");
  };
  const b = {
    claude: {},
    remote: {
      connect: async (c: { id: string }, tiers: string[]) => (asked.push(tiers), sessions.set(c.id, tiers), { allowed: tiers.length > 0, tiers }),
      allowed: async (id: string, t: string) => !!sessions.get(id)?.includes(t),
    },
    storage: {
      list: async (id: string, rel: string) => (need(id), { path: rel, entries: [...files.keys()].filter((k) => k.startsWith(rel ? `${rel}/` : "")).map((k) => ({ name: k.split("/").pop()!, dir: false, size: files.get(k)!.length, at: 0 })), used: 0, max: 1e9, free: 1e9 }),
      begin: async (id: string, rel: string, name: string, size: number) => (need(id), uploads.set("u1", { path: rel ? `${rel}/${name}` : name, data: new Uint8Array(size), got: 0 }), { id: "u1" }),
      write: async (id: string, up: string, offset: number, data: Uint8Array) => {
        need(id);
        const u = uploads.get(up)!;
        u.data.set(data, offset);
        u.got += data.length;
        return { got: u.got };
      },
      finish: async (id: string, up: string) => {
        need(id);
        const u = uploads.get(up)!;
        if (u.got !== u.data.length) throw new Error("missing");
        files.set(u.path, u.data);
        return { name: u.path.split("/").pop()! };
      },
      cancel: async () => ({ ok: true }),
      stat: async (id: string, rel: string) => (need(id), { name: rel.split("/").pop()!, size: files.get(rel)!.length }),
      read: async (id: string, rel: string, offset: number, length: number) => (need(id), files.get(rel)!.slice(offset, offset + length)),
    },
  } as unknown as MooncBridge;
  return { b, files, asked };
}

async function connected() {
  const w = wire();
  const p = pc();
  const host = createHostHandler(p.b, (event, payload) => w.pc.send({ type: "broadcast", event, payload } as never));
  w.pc.on("broadcast", { event: "req" }, async ({ payload }: { payload: unknown }) => {
    const req = payload as Req;
    try {
      w.pc.send({ type: "broadcast", event: "res", payload: { id: req.id, to: req.from, ok: true, result: await host.handle(req) } } as never);
    } catch (e) {
      w.pc.send({ type: "broadcast", event: "res", payload: { id: req.id, to: req.from, ok: false, error: (e as Error).message } } as never);
    }
  });
  const client = new RemoteClient(w.book, "storage");
  return { client, traffic: w.traffic, ...p };
}

describe("PC storage", () => {
  it("with remote control off, the PC only grants storage", async () => {
    const { client, asked } = await connected();
    await client.call("connect", { tiers: ["view", "terminal", "storage"] });
    expect(asked[0]).toEqual(["storage"]);
  });

  it("refuses storage requests from a device that isn't connected", async () => {
    const { client } = await connected();
    await expect(new StorageLink(client).call("list", { path: "" })).rejects.toThrow(/allowed/);
    await expect(client.call("storage.open", {})).rejects.toThrow(/Update MoonlightC/);
  });

  it("refuses storage requests that aren't end-to-end encrypted", async () => {
    const { client } = await connected();
    await client.call("connect", { tiers: ["storage"] });
    await expect(client.call("storage.list", { path: "" })).rejects.toThrow(/encrypted/);
    await expect(client.call("storage.sealed", { sid: "x", s: "AAAA" })).rejects.toThrow(/session/);
  });

  it("uploads and downloads a file over the channel, byte for byte", async () => {
    const { client, files, traffic } = await connected();
    await client.call("connect", { tiers: ["storage"] });
    const link = new StorageLink(client); // no direct link in tests: the channel path
    const data = new Uint8Array(200_000).map((_, i) => (i * 7) % 251);
    const saved = await uploadFile(link, "Chromebook", new File([data], "notes.bin"));
    expect(saved).toBe("notes.bin");
    expect(files.get("Chromebook/notes.bin")).toEqual(data);

    // The download lands in memory, then the browser saves it.
    let blob: Blob | undefined;
    vi.stubGlobal("document", { createElement: () => ({ click() {}, set href(_: string) {} }) });
    vi.stubGlobal("URL", { createObjectURL: (b: Blob) => ((blob = b), "blob:x"), revokeObjectURL() {} });
    let seen = 0;
    await downloadFile(link, "Chromebook/notes.bin", "notes.bin", data.length, (d) => (seen = d));
    expect(seen).toBe(data.length);
    expect(new Uint8Array(await blob!.arrayBuffer())).toEqual(data);
    // Everything that crossed the relay was sealed: neither the file's bytes nor its name are readable there.
    const all = traffic.join("");
    expect(all).not.toContain(toBase64(data.subarray(0, 3000)).slice(0, 400));
    expect(all).not.toContain("notes.bin");
    expect(all).toContain("storage.hello");
  });

  it("big files need a direct link", async () => {
    const { client } = await connected();
    const big = { name: "movie.mp4", size: SLOW_MAX + 1 } as File;
    await expect(uploadFile(new StorageLink(client), "", big)).rejects.toThrow(/direct link/);
  });

  it("post-quantum handshake: both sides get the same keys; tampering, replays and other sessions are refused", async () => {
    const hs = await startHandshake();
    expect(fromBase64(hs.hello.ek)).toHaveLength(1184); // ML-KEM-768
    const pcSide = await acceptHandshake(hs.hello);
    const me = await hs.finish(pcSide.reply);
    expect(me.sid).toBe(pcSide.session.sid);

    const msg = await me.seal({ id: "1", m: "list" }, new Uint8Array([9, 8, 7]));
    const got = await pcSide.session.open<{ id: string }>(msg);
    expect(got.h.id).toBe("1");
    expect([...got.bytes!]).toEqual([9, 8, 7]);
    await expect(pcSide.session.open(msg)).rejects.toThrow(/twice/); // replay

    const bad = await me.seal({ id: "2" });
    bad[20] ^= 1;
    await expect(pcSide.session.open(bad)).rejects.toThrow(/encryption check/);

    // A different session (another device, or an attacker's own handshake) can't read or forge messages.
    const other = await acceptHandshake((await startHandshake()).hello);
    await expect(other.session.open(await me.seal({ id: "3" }))).rejects.toThrow(/encryption check/);
    // Answers only open on the device that asked.
    const answer = await pcSide.session.seal({ id: "1", ok: true });
    expect((await me.open<{ ok: boolean }>(answer)).h.ok).toBe(true);
    await expect(pcSide.session.open(answer)).rejects.toThrow(/encryption check/);
  });

  it("a forged PC reply is rejected", async () => {
    const hs = await startHandshake();
    const real = await acceptHandshake(hs.hello);
    await expect(hs.finish({ ...real.reply, sid: "AAAAAAAAAAAAAAAA" })).rejects.toThrow(/didn't match/);
  });

  it("base64 and sizes", () => {
    const b = new Uint8Array(70_000).map((_, i) => i % 256);
    expect(fromBase64(toBase64(b))).toEqual(b);
    expect(bytes(512)).toBe("512 B");
    expect(bytes(1536)).toBe("1.5 KB");
    expect(bytes(5 * 1024 ** 3)).toBe("5.0 GB");
  });
});
