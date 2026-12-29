"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase/client";

// Remote control messages over the private Realtime channel "device:<id>" (see supabase/migrations/*_devices.sql).
// Requests carry the asking device's id; the PC answers with a matching "res". Terminal output and chat text stream
// as separate events addressed to that device.

/** One piece of a chat reply from the PC. A local model's tool calls come with the last piece. */
export type ChatPiece = { delta?: string; done?: boolean; error?: string; session?: string; toolCalls?: { id: string; name: string; args: Record<string, unknown> }[] };
export type Tier = "view" | "control" | "files" | "terminal" | "chat" | "storage";
export const TIER_LABELS: Record<Tier, string> = { view: "See the screen and hear its sound", control: "Use the mouse and keyboard", files: "Files in the home folder", terminal: "Terminal", chat: "Chat with its AI models", storage: "Keep files in its MoonlightC Storage folder" };

export type Req = { id: string; from: string; fromName: string; method: string; params?: Record<string, unknown> };
export type Res = { id: string; to: string; ok: boolean; result?: unknown; error?: string };
export type Device = { id: string; name: string; os: string | null; remote_enabled: boolean; storage_on?: boolean; local_models: string[]; app_version: string | null; last_seen: string; is_home?: boolean };

export const channelName = (deviceId: string) => `device:${deviceId}`;
export const isOnline = (d: Device, now = Date.now()) => now - Date.parse(d.last_seen) < 3 * 60_000;

/** This browser or app's id and name, as shown in the PC's "Allow this device?" prompt. */
export function thisClient() {
  let id = localStorage.getItem("moonc:client-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("moonc:client-id", id);
  }
  const ua = navigator.userAgent;
  const os = /iphone|ipad/i.test(ua) ? "iPhone/iPad" : /android/i.test(ua) ? "Android" : /cros/i.test(ua) ? "Chromebook" : /mac os/i.test(ua) ? "Mac" : /windows/i.test(ua) ? "Windows PC" : "Computer";
  const browser = /edg\//i.test(ua) ? "Edge" : /chrome|crios/i.test(ua) ? "Chrome" : /firefox|fxios/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "browser";
  return { id, name: `${browser} on ${os}` };
}

export async function joinChannel(deviceId: string, presence: Record<string, unknown>) {
  const sb = supabase();
  await sb.realtime.setAuth();
  // Supabase keeps one channel per PC in a page: the AI link, remote control and the PC's own host share it (each
  // reads only answers addressed to it), and it closes when the last one leaves.
  const ch = sb.channel(channelName(deviceId), { config: { private: true, broadcast: { self: false }, presence: { key: String(presence.key ?? crypto.randomUUID()) } } });
  users.set(ch, (users.get(ch) ?? 0) + 1);
  return ch;
}
const users = new Map<RealtimeChannel, number>();
const joins = new WeakMap<RealtimeChannel, Promise<void>>();

export function leaveChannel(ch: RealtimeChannel) {
  const n = (users.get(ch) ?? 1) - 1;
  if (n > 0) return void users.set(ch, n);
  users.delete(ch);
  joins.delete(ch);
  supabase().removeChannel(ch);
}

/** Joined (a second subscribe on a shared channel never answers, so everyone waits on the first one). */
export function subscribed(ch: RealtimeChannel) {
  let p = joins.get(ch);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      ch.subscribe((status, err) => {
        if (status === "SUBSCRIBED") resolve();
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
          reject(new Error(/unauthorized|denied|policy/i.test(String(err?.message ?? "")) ? "Two-step sign-in is needed on both devices." : "Couldn't reach your PC. Check that MoonlightC is open on it."));
      });
    });
    joins.set(ch, p);
    p.catch(() => joins.delete(ch));
  }
  return p;
}

/** The phone/browser side: send requests to the PC and wait for answers. */
export class RemoteClient {
  private pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private onTerm = new Map<string, (data: string) => void>();
  private onChat = new Map<string, (delta: ChatPiece) => void>();
  private onTool = new Map<string, (t: { callId: string; name: string; args?: Record<string, unknown> }) => void>();
  readonly me: { id: string; name: string };
  /** role: a separate connection from this device (remote control vs. the AI link), so ending one keeps the other. */
  constructor(
    private ch: RealtimeChannel,
    role?: string,
  ) {
    const c = thisClient();
    this.me = role ? { id: `${c.id}:${role}`, name: c.name } : c;
    const parts = new Map<string, string[]>();
    ch.on("broadcast", { event: "part" }, ({ payload }) => {
      const pt = payload as { id: string; to: string; i: number; n: number; data: string };
      if (pt.to !== this.me.id || !this.pending.has(pt.id) || !(pt.n > 0 && pt.n <= 400)) return;
      const got = parts.get(pt.id) ?? Array<string>(pt.n);
      got[pt.i] = pt.data;
      parts.set(pt.id, got);
      if (got.filter((x) => x !== undefined).length < pt.n) return;
      parts.delete(pt.id);
      settle(JSON.parse(got.join("")) as Res);
    });
    ch.on("broadcast", { event: "res" }, ({ payload }) => settle(payload as Res));
    const settle = (r: Res) => {
      if (r.to !== this.me.id) return;
      const p = this.pending.get(r.id);
      if (!p) return;
      clearTimeout(p.timer);
      this.pending.delete(r.id);
      if (r.ok) p.resolve(r.result);
      else p.reject(new Error(r.error ?? "Something went wrong on your PC."));
    };
    ch.on("broadcast", { event: "term" }, ({ payload }) => {
      const t = payload as { to: string; termId: string; data: string };
      if (t.to === this.me.id) this.onTerm.get(t.termId)?.(t.data);
    });
    ch.on("broadcast", { event: "chat" }, ({ payload }) => {
      const c = payload as { to: string; reqId: string; delta?: string; done?: boolean; error?: string };
      if (c.to === this.me.id) this.onChat.get(c.reqId)?.(c);
    });
    ch.on("broadcast", { event: "tool" }, ({ payload }) => {
      const t = payload as { to: string; reqId: string; callId: string; name: string; args?: Record<string, unknown> };
      if (t.to === this.me.id) this.onTool.get(t.reqId)?.(t);
    });
  }
  call<T = unknown>(method: string, params?: Record<string, unknown>, timeoutMs = 20_000): Promise<T> {
    const id = crypto.randomUUID();
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(method === "connect" ? "Your PC didn't answer. Someone needs to click Allow on it." : "Your PC didn't answer in time."));
      }, timeoutMs);
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
      const req: Req = { id, from: this.me.id, fromName: this.me.name, method, params };
      this.ch.send({ type: "broadcast", event: "req", payload: req });
    });
  }
  listenTerminal(termId: string, cb: (data: string) => void) {
    this.onTerm.set(termId, cb);
    return () => this.onTerm.delete(termId);
  }
  /** Claude Code on the PC wants to use the tab shared in this browser. */
  listenTool(reqId: string, cb: (t: { callId: string; name: string; args?: Record<string, unknown> }) => void) {
    this.onTool.set(reqId, cb);
    return () => this.onTool.delete(reqId);
  }
  listenChat(reqId: string, cb: (c: ChatPiece) => void) {
    this.onChat.set(reqId, cb);
    return () => this.onChat.delete(reqId);
  }
}

/** Public servers that only tell each side its own internet address, so the two can stream video directly. */
export const ICE: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];

/** Send a file to the PC (in pieces: messages have a size cap). Up to 25 MB. */
export async function uploadToPc(client: RemoteClient, dir: string, file: File) {
  if (file.size > 25 * 1024 * 1024) throw new Error("Files over 25 MB can't be sent to the PC.");
  const url = await new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result));
    r.onerror = () => fail(new Error("Couldn't read that file."));
    r.readAsDataURL(file);
  });
  return sendToPc(client, dir, file.name, url.slice(url.indexOf(",") + 1));
}

/** Base64 file data to the PC, in pieces. */
export async function sendToPc(client: RemoteClient, dir: string, name: string, data: string) {
  const size = 90_000;
  const n = Math.max(1, Math.ceil(data.length / size));
  const upload = crypto.randomUUID();
  let result: unknown;
  for (let i = 0; i < n; i++) result = await client.call("files.part", { upload, i, n, dir, name, data: data.slice(i * size, (i + 1) * size) }, 60_000);
  return result as { saved: string };
}

/** Which kinds of routes a connection description offers (direct, internet, relay), for the activity log. */
export function routeKinds(sdp?: string | null) {
  const n = { host: 0, srflx: 0, relay: 0 };
  for (const m of (sdp ?? "").matchAll(/ typ (host|srflx|relay)/g)) n[m[1] as keyof typeof n]++;
  return `direct ${n.host}, internet ${n.srflx}, relay ${n.relay}`;
}

/** ICE servers plus a relay (when the server has one) for networks that block direct video. Cached for an hour. */
let relay: { at: number; list: RTCIceServer[] } | undefined;
export const forgetRelay = () => void (relay = undefined);
export async function iceServers(): Promise<RTCIceServer[]> {
  if (relay && Date.now() - relay.at < 3_600_000) return [...ICE, ...relay.list];
  try {
    const { data } = await supabase().auth.getSession();
    const r = await fetch("/api/turn", { headers: data.session ? { authorization: `Bearer ${data.session.access_token}` } : {}, cache: "no-store" });
    const d = r.ok ? ((await r.json()) as { iceServers?: RTCIceServer[]; reason?: string }) : { reason: `relay check answered ${r.status}` };
    const list = d.iceServers ?? [];
    relayWhy = list.length ? "" : (d.reason ?? "no relay");
    // Only remember a real answer: one failed fetch on a bad network must not mean "no relay" for an hour.
    if (list.length) relay = { at: Date.now(), list };
    return [...ICE, ...list];
  } catch (e) {
    relayWhy = `relay check failed: ${e instanceof Error ? e.message : String(e)}`;
    return ICE;
  }
}
let relayWhy = "";
/** Why the last relay check gave no relay ("" when it did), for the activity log. */
export const noRelayReason = () => relayWhy;

/** Opus at music quality in stereo (the default is tuned for voices on calls). */
export const hifiAudio = (sdp?: string) => (sdp ?? "").replace(/useinbandfec=1/g, "useinbandfec=1;stereo=1;sprop-stereo=1;maxaveragebitrate=192000");

/**
 * Asks the PC to start its video near full quality instead of climbing up from a blurry picture over the first
 * seconds. Chrome reads x-google-start-bitrate from the other side's description, so the viewer adds it to the offer
 * it sends (its own copy stays untouched). Kilobits a second.
 */
export function fastStart(sdp: string | undefined, kbps = 6000) {
  if (!sdp) return sdp;
  const video = new Set([...sdp.matchAll(/a=rtpmap:(\d+) (?:H264|VP8|VP9|AV1)\/90000/g)].map((m) => m[1]));
  return sdp.replace(/a=fmtp:(\d+) ([^\r\n]*)/g, (line, pt: string, params: string) =>
    video.has(pt) && !params.includes("x-google-start-bitrate") ? `${line};x-google-start-bitrate=${kbps}` : line,
  );
}

/** Wait until the connection knows all its possible network paths (so one message carries everything). */
// Up to 10 s: on strict networks the relay route (over the web port) can take several seconds to find.
export function gathered(pc: RTCPeerConnection, ms = 10_000) {
  return new Promise<void>((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    const t = setTimeout(resolve, ms);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(t);
        resolve();
      }
    });
  });
}

/** Security levels (Settings > Account): how much of a sign-in reaching your PCs needs. */
export const SECURITY_LEVELS = [
  { name: "Password only", about: "Your password reaches your PCs: screen, files and terminal. Easiest, least safe." },
  { name: "Balanced", about: "Your password reaches the screen. Files and terminal need your two-step code." },
  { name: "Strict", about: "Everything on your PCs needs your two-step code. (Default)" },
  { name: "Maximum", about: "A two-step code entered in the last 15 minutes for every remote session." },
] as const;
export const FRESH_MS = 15 * 60_000;

/** When this sign-in last entered a two-step code (ms; 0 = never). */
export async function lastCodeAt() {
  const { data } = await supabase().auth.getSession();
  try {
    const amr = (JSON.parse(atob((data.session?.access_token ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).amr ?? []) as { method: string; timestamp: number }[];
    return Math.max(0, ...amr.filter((a) => /totp|mfa/.test(a.method)).map((a) => a.timestamp * 1000));
  } catch {
    return 0;
  }
}

/** This device may reach your PCs at your security level (the PC checks again for files, terminal and Maximum). */
export async function canReachPcs() {
  const sb = supabase();
  const level = ((await sb.rpc("security_level")).data as number | null) ?? 2;
  if (level <= 1) return true;
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.currentLevel !== "aal2") return false;
  return level < 3 || Date.now() - (await lastCodeAt()) < FRESH_MS - 60_000;
}

/** A note signed by the MoonlightC website saying where this device is (for PCs that allow only certain places). */
export const whereAmI = async () =>
  fetch("https://moonlightc.netlify.app/api/attest", {
    cache: "no-store",
    headers: { authorization: `Bearer ${(await supabase().auth.getSession()).data.session?.access_token ?? ""}` },
  })
    .then((r) => r.json())
    .catch(() => undefined);

/**
 * Puts the PC's sound in its own stream group, so the browser stops holding each video frame back to line it up
 * with the sound (that wait was ~70 ms). For controlling a PC, the picture coming first matters more than lip sync.
 */
export function unsyncAudio(sdp: string) {
  return sdp
    .split(/(?=\r?\nm=)/)
    .map((sec) => (/^\r?\n?m=audio/.test(sec) ? sec.replace(/a=msid:\S+ /g, "a=msid:moonc-sound ").replace(/( msid:)\S+ /g, "$1moonc-sound ") : sec))
    .join("");
}
