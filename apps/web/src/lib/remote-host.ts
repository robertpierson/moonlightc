"use client";

import { reportError } from "./analytics";
import type { MooncBridge } from "./desktop";
import { claudeText, tabRuns } from "./claude-code";
import { relayInUse } from "./relay-stats";
import { cleanMessages, cleanTools, streamLocalChat } from "./local-chat";
import { ranHere, runHere } from "./engine";
import { getState } from "./store";
import { supabase } from "./supabase/client";
import { fromBase64, toBase64, type Answer, type Ask, type StorageMethod } from "./pc-storage";
import { acceptHandshake, type Hello, type Session } from "./storage-crypto";
import { gathered, hifiAudio, ICE, iceServers, noRelayReason, routeKinds, type Req } from "./remote";

const OLLAMA = "http://127.0.0.1:11434";

/** Models downloaded in Stjarna itself go to other devices as "engine:<file>"; Ollama's keep their own names. */
export const ENGINE_PREFIX = "engine:";
const ENGINE_URL = "http://127.0.0.1:39391/v1";

export async function localModels(): Promise<string[]> {
  const ollama = await fetch(`${OLLAMA}/api/tags`)
    .then((r) => r.json() as Promise<{ models?: { name: string }[] }>)
    .then((d) => (d.models ?? []).map((m) => m.name))
    .catch(() => [] as string[]);
  const eng = typeof window === "undefined" ? undefined : (window as { moonc?: MooncBridge }).moonc?.engine;
  const own = eng
    ? await eng
        .status()
        .then((st) => (st.installed ? eng.models() : []))
        .then((list) => list.filter((m) => m.source === "moonlightc").map((m) => ENGINE_PREFIX + m.id))
        .catch(() => [] as string[])
    : [];
  return [...ollama, ...own].slice(0, 60);
}

/** The PC side of remote control: turns requests into desktop-app calls. Every call is permission-checked there too. */
export function createHostHandler(
  b: MooncBridge,
  send: (event: string, payload: unknown) => void,
) {
  const terms = new Map<
    string,
    { owner: string; off: () => void; flush: ReturnType<typeof setInterval> }
  >();
  const closeTerm = (id: string) => {
    const t = terms.get(id);
    if (!t) return;
    t.off();
    clearInterval(t.flush);
    b.terminals.kill(id);
    terms.delete(id);
  };
  const ownTerm = (req: Req) => {
    const id = String(req.params?.termId ?? "");
    if (terms.get(id)?.owner !== req.from)
      throw new Error("That terminal isn't yours.");
    return id;
  };
  // Live screen video, one per connected device (only for devices allowed to see the screen).
  const rtc = new Map<string, { pc: RTCPeerConnection; stream: MediaStream }>();
  // One screen capture per connected device, shared by live video and pictures: Windows may refuse a second capture
  // in the same app (with administrator rights it does). Sound if the system allows it, otherwise video only.
  const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 };
  const captures = new Map<string, Promise<MediaStream>>();
  const capture = (id: string) => {
    let c = captures.get(id);
    if (!c) {
      c = (async () => {
        await b.remote.allowStream(id);
        try {
          return await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 60 } }, audio });
        } catch (err) {
          void b.remote.note(id, `screen capture with sound failed: ${err instanceof Error ? err.message : String(err)}`);
          await new Promise((r) => setTimeout(r, 600)); // let Windows let go of the failed capture
          await b.remote.allowStream(id);
          return navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 60 } }, audio: false });
        }
      })();
      captures.set(id, c);
      c.catch(() => captures.delete(id));
    }
    return c;
  };
  // Pictures mode (networks that block live video): cut from that live capture, far quicker than fresh screenshots.
  const shots = new Map<string, Promise<HTMLVideoElement>>();
  const shotSource = (id: string) => {
    let s = shots.get(id);
    if (!s) {
      s = (async () => {
        const video = document.createElement("video");
        video.muted = true;
        video.srcObject = new MediaStream((await capture(id)).getVideoTracks());
        await video.play();
        return video;
      })();
      shots.set(id, s);
      s.catch(() => shots.delete(id));
    }
    return s;
  };
  const uploads = new Map<string, { from: string; parts: string[]; at: number }>();
  const closeRtc = (id: string) => {
    const r = rtc.get(id);
    if (!r) return;
    r.stream.getTracks().forEach((t) => t.stop()); // its own copies; the capture stays for pictures
    r.pc.close();
    rtc.delete(id);
  };
  // The device disconnected: stop capturing the screen for it.
  const closeShot = (id: string) => {
    closeRtc(id);
    shots.delete(id);
    captures
      .get(id)
      ?.then((st) => st.getTracks().forEach((t) => t.stop()))
      .catch(() => {});
    captures.delete(id);
  };
  // PC storage: one direct link per device for file bytes (no relay: that one is metered).
  const storagePcs = new Map<string, RTCPeerConnection>();
  // The end-to-end encrypted session per device (post-quantum handshake). Nothing unsealed is answered.
  const storageKeys = new Map<string, Session>();
  const closeStorage = (id: string) => {
    storagePcs.get(id)?.close();
    storagePcs.delete(id);
    storageKeys.delete(id);
  };
  /** Opens a sealed request from `from`, runs it, and seals the answer. */
  const sealedCall = async (from: string, blob: Uint8Array) => {
    const session = storageKeys.get(from);
    if (!session) throw new Error("Start a secure storage session first.");
    const { h, bytes } = await session.open<Ask>(blob);
    let answer: Answer;
    let back: Uint8Array | undefined;
    try {
      const out = await storageCall(from, h.m, h.p ?? {}, bytes);
      answer = { id: h.id, ok: true, r: out.r };
      back = out.bytes;
    } catch (err) {
      answer = { id: h.id, ok: false, e: err instanceof Error ? err.message : String(err) };
    }
    return session.seal(answer, back);
  };
  const storageCall = async (from: string, m: unknown, p: Record<string, unknown>, bytes?: Uint8Array): Promise<{ r: unknown; bytes?: Uint8Array }> => {
    const s = b.storage;
    if (!s) throw new Error("Stjarna on this PC is too old for PC storage. Update it there.");
    const path = String(p.path ?? "");
    const name = String(p.name ?? "");
    const id = String(p.id ?? "");
    switch (m as StorageMethod) {
      case "list":
        return { r: await s.list(from, path) };
      case "mkdir":
        return { r: await s.mkdir(from, path, name) };
      case "remove":
        return { r: await s.remove(from, path) };
      case "rename":
        return { r: await s.rename(from, path, name) };
      case "begin":
        return { r: await s.begin(from, path, name, Number(p.size)) };
      case "write":
        if (!bytes) throw new Error("Bad upload piece.");
        return { r: await s.write(from, id, Number(p.offset), bytes) };
      case "finish":
        return { r: await s.finish(from, id) };
      case "cancel":
        return { r: await s.cancel(from, id) };
      case "stat":
        return { r: await s.stat(from, path) };
      case "read":
        return { r: null, bytes: await s.read(from, path, Number(p.offset), Number(p.length)) };
      default:
        throw new Error("Unknown request.");
    }
  };
  // Claude Code replies being written, by device and request, so the device's Stop button really stops them.
  const claudeRuns = new Map<string, string>();
  // Claude Code replies that use a tab shared on another device: who asked, and which calls wait for that device.
  const browserRuns = new Map<string, { from: string; reqId: string }>();
  const browserCalls = new Map<string, string>(); // callId -> the device that must answer
  const offTool = b.claude.onTool?.((runId, callId, name, args) => {
    if (tabRuns.has(runId)) return;
    const run = browserRuns.get(runId);
    if (!run) return void b.claude.toolResult?.(callId, { error: "That chat ended." });
    browserCalls.set(callId, run.from);
    send("tool", { to: run.from, reqId: run.reqId, callId, name, args });
  });
  const stopBrowserRuns = (gone: (from: string) => boolean) => {
    for (const [runId, r] of browserRuns) if (gone(r.from)) void b.claude.stop(runId);
  };
  const need = async (req: Req, tier: string) => {
    if (!(await b.remote.allowed(req.from, tier)))
      throw new Error(
        "This device isn't allowed to do that. Connect again and allow it on the PC.",
      );
  };

  const handle = async (req: Req): Promise<unknown> => {
    const p = req.params ?? {};
    switch (req.method) {
      case "hello":
        return { name: (await b.device.info()).name };
      case "connect": {
        // This account's security level and id: the PC checks the other device's signed note against them.
        const sb = supabase();
        const [lv, me] = await Promise.all([sb.rpc("security_level"), sb.auth.getUser()]);
        const asked = Array.isArray(p.tiers) ? (p.tiers as string[]) : [];
        return b.remote.connect(
          { id: req.from, name: req.fromName },
          // Remote control off (only PC storage on): storage is all this PC answers.
          getState().remoteEnabled ? asked : asked.filter((t) => t === "storage"),
          p.where,
          // If the level can't be read, the strictest one applies.
          { level: typeof lv.data === "number" ? lv.data : 3, uid: me.data.user?.id ?? "" },
        );
      }
      case "storage.hello": {
        await need(req, "storage");
        closeStorage(req.from);
        const { reply, session } = await acceptHandshake(p as unknown as Hello);
        storageKeys.set(req.from, session);
        return reply;
      }
      case "storage.sealed": {
        await need(req, "storage");
        if (storageKeys.get(req.from)?.sid !== p.sid) throw new Error("This storage session ended. Open storage again.");
        return { s: toBase64(await sealedCall(req.from, fromBase64(String(p.s ?? "")))) };
      }
      case "storage.rtc": {
        await need(req, "storage");
        if (!storageKeys.has(req.from)) throw new Error("Start a secure storage session first.");
        storagePcs.get(req.from)?.close();
        const pc = new RTCPeerConnection({ iceServers: ICE });
        storagePcs.set(req.from, pc);
        pc.addEventListener("datachannel", (e) => {
          const dc = e.channel;
          if (dc.label !== "storage") return dc.close();
          dc.binaryType = "arraybuffer";
          dc.addEventListener("message", async (ev) => {
            if (typeof ev.data === "string") return; // only sealed messages
            try {
              const out = await sealedCall(req.from, new Uint8Array(ev.data as ArrayBuffer));
              if (dc.readyState === "open") dc.send(out as Uint8Array<ArrayBuffer>);
            } catch {
              // Not sealed with this session's keys: dropped without an answer.
            }
          });
        });
        await pc.setRemoteDescription({ type: "offer", sdp: String(p.sdp ?? "") });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc, 5000);
        return { sdp: pc.localDescription?.sdp };
      }
      case "rtc.offer": {
        let step = "permission";
        try {
          await need(req, "view");
          closeRtc(req.from);
          step = "screen capture";
          // Copies of the shared capture (60 frames a second; the graphics chip encodes it). Sound only on the first try.
          const shared = await capture(req.from);
          const stream = new MediaStream((p.noAudio ? shared.getVideoTracks() : shared.getTracks()).map((t) => t.clone()));
          stream.getVideoTracks().forEach((t) => (t.contentHint = "detail"));
          stream.getAudioTracks().forEach((t) => (t.contentHint = "music"));
          step = "video connection";
          const pc = new RTCPeerConnection({ iceServers: await iceServers() });
          rtc.set(req.from, { pc, stream });
          stream.getTracks().forEach((t) => pc.addTrack(t, stream));
          // Room for sharp, smooth video and clear sound on a good connection (WebRTC lowers it when the network is slow).
          // Like Moonlight: up to 20 Mbps on a direct route; 8 through the relay, which has a monthly allowance.
          const tune = (videoMax = 20_000_000) =>
            pc.getSenders().forEach((s) => {
              const p = s.getParameters();
              if (!p.encodings?.length) return;
              const e = p.encodings[0] as RTCRtpEncodingParameters & { priority?: string; networkPriority?: string };
              e.maxBitrate = s.track?.kind === "audio" ? 192_000 : videoMax;
              if (s.track?.kind === "video") e.maxFramerate = 60;
              // Marked urgent on the network, so routers and Wi-Fi send it ahead of downloads.
              e.priority = e.networkPriority = "high";
              s.setParameters(p).catch(() => {});
            });
          pc.addEventListener("connectionstatechange", () => {
            if (pc.connectionState === "failed" || pc.connectionState === "closed") closeRtc(req.from);
          });
          // Every 2 s: tell the viewer how this PC encodes (its Speed details), and stay modest on the relay.
          let reply: RTCDataChannel | undefined;
          let onRelay = false;
          let before: { time: number; frames: number } | undefined;
          const report = setInterval(async () => {
            if (pc.connectionState === "closed") return clearInterval(report);
            const all = [...((await pc.getStats().catch(() => undefined))?.values() ?? [])] as Record<string, unknown>[];
            const out = all.find((x) => x.type === "outbound-rtp" && x.kind === "video");
            if (relayInUse(all) !== onRelay) tune((onRelay = !onRelay) ? 8_000_000 : 20_000_000);
            if (!out || reply?.readyState !== "open") return;
            const now = { time: Number(out.totalEncodeTime ?? 0), frames: Number(out.framesEncoded ?? 0) };
            const frames = before ? now.frames - before.frames : 0;
            const encodeMs = before && frames > 0 ? Math.round(((now.time - before.time) / frames) * 10000) / 10 : undefined;
            before = now;
            reply.send(JSON.stringify({ stats: { hw: typeof out.powerEfficientEncoder === "boolean" ? out.powerEfficientEncoder : undefined, encoder: out.encoderImplementation, encodeMs } }));
          }, 2000);
          // Mouse and keyboard over the same direct connection (much faster than the server channel);
          // every event is still checked by the desktop app ("use the mouse and keyboard" must be allowed).
          pc.addEventListener("datachannel", (e) => {
            if (e.channel.label === "input") reply = e.channel;
            e.channel.addEventListener("message", (m) => {
              try {
                const a = JSON.parse(String(m.data));
                // Game mode asks for smooth motion over sharp text (and back again when it ends).
                if (a.action === "hint") {
                  const motion = a.hint === "motion";
                  // Send no more pixels than the viewer's screen shows: a 1366x768 laptop gets about half the data,
                  // which means less to encode, send and decode, so fewer lost packets and less delay.
                  // ponytail: zooming in on the viewer looks softer; send full size on zoom if anyone asks.
                  const size = stream.getVideoTracks()[0]?.getSettings();
                  const fit = Number(a.w) > 0 && Number(a.h) > 0 && size?.width && size?.height ? Math.min(4, Math.max(1, size.width / Number(a.w), size.height / Number(a.h))) : 1;
                  stream.getVideoTracks().forEach((t) => {
                    t.contentHint = motion ? "motion" : "detail";
                    t.applyConstraints({ frameRate: { ideal: 60 } }).catch(() => {});
                  });
                  // Game mode: a bit smaller picture that never stutters (quicker to encode, send and decode).
                  pc.getSenders()
                    .filter((s) => s.track?.kind === "video")
                    .forEach((s) => {
                      const p = s.getParameters();
                      if (!p.encodings?.length) return;
                      p.encodings[0].scaleResolutionDownBy = motion ? Math.max(fit, 1.5) : fit;
                      (p as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference = motion ? "maintain-framerate" : "balanced";
                      s.setParameters(p).catch(() => {});
                    });
                  return;
                }
                b.remote.input(req.from, a).catch(() => {});
              } catch {}
            });
          });
          step = "video setup";
          await pc.setRemoteDescription({ type: "offer", sdp: String(p.sdp ?? "") });
          const answer = await pc.createAnswer();
          await pc.setLocalDescription({ type: "answer", sdp: hifiAudio(answer.sdp) });
          tune();
          step = "network check";
          await gathered(pc);
          void b.remote.note(req.from, `live video routes: viewer ${routeKinds(String(p.sdp ?? ""))}; PC ${routeKinds(pc.localDescription?.sdp)}${noRelayReason() ? ` (PC has no relay: ${noRelayReason()})` : ""}`);
          return { sdp: pc.localDescription?.sdp };
        } catch (e) {
          const m = `PC ${step}: ${e instanceof Error ? e.message : String(e)}`;
          reportError(m, "remote");
          void b.remote.note(req.from, m);
          throw new Error(m);
        }
      }
      case "open.url":
        await need(req, "control");
        return b.remote.openUrl(req.from, String(p.url ?? ""));
      case "clipboard.get":
        await need(req, "control");
        return b.remote.clipboardGet(req.from);
      case "clipboard.set":
        await need(req, "control");
        return b.remote.clipboardSet(req.from, String(p.text ?? ""));
      // Is this device still connected here? (After this PC restarts, its old links aren't.)
      case "ping":
        await need(req, "chat");
        return { ok: true };
      case "status":
        await need(req, "view");
        return b.remote.status();
      // The viewer's own errors, written to this PC's activity log (so a broken live video can be fixed).
      case "note":
        await need(req, "view");
        return b.remote.note(req.from, String(p.text ?? "").slice(0, 500));
      case "power":
        await need(req, "control");
        return b.remote.power(req.from, p.what as "lock" | "sleep" | "restart" | "shutdown");
      // Claude Code on this PC, for your other devices (needs "chat with the AI models on this PC").
      case "claude.status":
        await need(req, "chat");
        // limits: this PC lowers Claude Code's permission when the other device asks for less.
        return { ...(await b.claude.status()), limits: true };
      case "claude": {
        await need(req, "chat");
        const reqId = String(p.reqId ?? req.id).slice(0, 64);
        const runId = crypto.randomUUID();
        const browser = p.browser === true && !!b.claude.onTool;
        claudeRuns.set(`${req.from} ${reqId}`, runId);
        if (browser) browserRuns.set(runId, { from: req.from, reqId });
        const off = b.claude.onEvent((id, raw) => {
          if (id !== runId) return;
          let e: { type?: string; subtype?: string; is_error?: boolean; session_id?: string; result?: string; message?: { content?: Parameters<typeof claudeText>[0] } };
          try {
            e = JSON.parse(raw);
          } catch {
            return;
          }
          const text = e.type === "assistant" ? claudeText(e.message?.content) : "";
          if (text || e.session_id) send("chat", { to: req.from, reqId, delta: text, session: e.session_id });
          if (e.type === "result" || e.type === "exit") {
            off();
            claudeRuns.delete(`${req.from} ${reqId}`);
            browserRuns.delete(runId);
            send("chat", { to: req.from, reqId, done: true, ...(e.type === "result" && (e.is_error || e.subtype !== "success") ? { error: e.result || "Claude Code stopped." } : {}) });
          }
        });
        // The permission is this PC's own setting (Settings > Code permission). The other device can ask for less, never for more.
        const order = ["plan", "ask", "auto", "bypass"] as const;
        const own = getState().codePermission ?? "auto";
        const permission = p.permission === undefined ? own : order[Math.max(0, Math.min(order.indexOf(own), order.indexOf(p.permission as typeof own)))];
        await b.claude.run(runId, String(p.prompt ?? "").slice(0, 100_000), p.session ? String(p.session) : undefined, String(p.model ?? ""), p.effort ? String(p.effort) : undefined, permission, undefined, browser);
        return { started: true };
      }
      // What the shared tab answered.
      case "claude.tool": {
        await need(req, "chat");
        const callId = String(p.callId ?? "");
        if (browserCalls.get(callId) !== req.from) throw new Error("That step isn't yours.");
        browserCalls.delete(callId);
        await b.claude.toolResult?.(callId, p.result);
        return { ok: true };
      }
      case "claude.stop": {
        await need(req, "chat");
        const runId = claudeRuns.get(`${req.from} ${String(p.reqId ?? "").slice(0, 64)}`);
        if (runId) await b.claude.stop(runId);
        return { ok: true };
      }
      case "rtc.stop":
        closeRtc(req.from);
        return { ok: true };
      case "disconnect":
        closeRtc(req.from);
        stopBrowserRuns((from) => from === req.from);
        for (const [id, t] of terms) if (t.owner === req.from) closeTerm(id);
        return b.remote.end(req.from, "disconnected from the other device");
      case "shot": {
        await need(req, "view");
        const video = await shotSource(req.from);
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const c = (p.crop ?? {}) as { x?: number; y?: number; w?: number; h?: number };
        const f = (v: unknown, d: number) => (typeof v === "number" && v >= 0 && v <= 1 ? v : d);
        const cw = Math.max(0.02, f(c.w, 1));
        const ch = Math.max(0.02, f(c.h, 1));
        const sx = Math.min(f(c.x, 0), 1 - cw) * vw;
        const sy = Math.min(f(c.y, 0), 1 - ch) * vh;
        const sw = cw * vw;
        const sh = ch * vh;
        const out = Math.max(64, Math.round(Math.min(Number(p.maxW) || 1280, 1920, sw)));
        const oh = Math.max(36, Math.round((out * sh) / sw));
        const canvas = new OffscreenCanvas(out, oh);
        canvas.getContext("2d")!.drawImage(video, sx, sy, sw, sh, 0, 0, out, oh);
        const blob = await canvas.convertToBlob({ type: "image/webp", quality: Math.min(0.9, Math.max(0.3, Number(p.q) || 0.72)) });
        const url = await new Promise<string>((done) => {
          const r = new FileReader();
          r.onload = () => done(String(r.result));
          r.readAsDataURL(blob);
        });
        return { url, fullW: vw, fullH: vh };
      }
      case "frame":
        return b.remote.frame(req.from);
      case "input":
        return b.remote.input(req.from, p as never);
      case "files.list":
        return b.remote.list(req.from, p.dir as string | undefined);
      case "files.read":
        return b.remote.read(req.from, String(p.path ?? ""));
      case "exec":
        return b.remote.exec(req.from, String(p.command ?? ""), p.cwd ? String(p.cwd) : undefined);
      // A file in pieces (messages have a size cap): kept until the last piece, then written like files.write.
      case "files.part": {
        await need(req, "files");
        const id = String(p.upload ?? "").slice(0, 64);
        const i = Number(p.i);
        const n = Number(p.n);
        if (!id || !(n > 0 && n <= 400) || !(i >= 0 && i < n)) throw new Error("Bad upload.");
        for (const [k, u] of uploads) if (Date.now() - u.at > 10 * 60_000) uploads.delete(k);
        // A few uploads at a time per PC is plenty; more would just fill memory.
        if (!uploads.has(id) && uploads.size >= 4) throw new Error("Too many files sending at once. Wait for one to finish.");
        const got = uploads.get(id) ?? { from: req.from, parts: Array<string>(n), at: Date.now() };
        if (got.from !== req.from) throw new Error("Bad upload.");
        // Pieces are about 90 KB; a much bigger one isn't from Stjarna.
        const piece = String(p.data ?? "");
        if (piece.length > 150_000) throw new Error("Bad upload.");
        got.parts[i] = piece;
        uploads.set(id, got);
        if (got.parts.filter((x) => typeof x === "string").length < n) return { ok: true }; // (filter skips missing pieces)
        uploads.delete(id);
        return b.remote.write(req.from, String(p.dir ?? ""), String(p.name ?? ""), got.parts.join(""));
      }
      case "files.write":
        return b.remote.write(
          req.from,
          String(p.dir ?? ""),
          String(p.name ?? ""),
          String(p.data ?? ""),
        );
      case "term.open": {
        await need(req, "terminal");
        const t = await b.terminals.create({
          cols: Number(p.cols) || 100,
          rows: Number(p.rows) || 30,
        });
        let buf = "";
        const off = b.terminals.onData(t.id, (d) => (buf += d));
        // Batch output so the channel isn't flooded.
        const flush = setInterval(() => {
          if (!buf) return;
          send("term", {
            to: req.from,
            termId: t.id,
            data: buf.slice(-60_000),
          });
          buf = "";
        }, 80);
        terms.set(t.id, { owner: req.from, off, flush });
        return { termId: t.id };
      }
      case "term.write":
        await need(req, "terminal");
        b.terminals.write(ownTerm(req), String(p.data ?? "").slice(0, 10_000));
        return { ok: true };
      case "term.close":
        closeTerm(ownTerm(req));
        return { ok: true };
      case "models":
        await need(req, "chat");
        return { models: await localModels() };
      case "chat": {
        await need(req, "chat");
        const reqId = String(p.reqId ?? req.id).slice(0, 64);
        const model = String(p.model ?? "").slice(0, 300);
        const messages = cleanMessages(p.messages);
        const tools = cleanTools(p.tools);
        // Stream the local model's answer back as it's written. Tool calls (the browser tab on the asking device)
        // come back with the last piece; that device runs them and asks again with the results.
        (async () => {
          let pending = "";
          let last = Date.now();
          try {
            const engineId = model.startsWith(ENGINE_PREFIX) ? model.slice(ENGINE_PREFIX.length) : undefined;
            if (engineId) {
              if (!b.engine) throw new Error("Update Stjarna on this PC to use its own models from other devices.");
              await b.engine.ensure(engineId);
            } else await runHere(model);
            const own = engineId ?? (ranHere(model) ? `ollama/${model}` : undefined);
            const { toolCalls } = await streamLocalChat(
              `${own ? ENGINE_URL : `${OLLAMA}/v1`}/chat/completions`,
              { model: own ?? model, messages, tools },
              (d) => {
                pending += d;
                if (Date.now() - last > 120) {
                  send("chat", { to: req.from, reqId, delta: pending });
                  pending = "";
                  last = Date.now();
                }
              },
            );
            send("chat", { to: req.from, reqId, delta: pending, done: true, ...(toolCalls.length ? { toolCalls } : {}) });
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            send("chat", {
              to: req.from,
              reqId,
              ...(pending ? { delta: pending } : {}),
              error: /fetch failed|Failed to fetch|ECONNREFUSED/i.test(msg) ? "The model on the PC didn't answer. Open Stjarna on the PC and try again." : msg,
              done: true,
            });
          }
        })();
        return { started: true };
      }
      default: {
        // Storage requests that aren't end-to-end encrypted (an older Stjarna on the other device) are refused.
        if (req.method.startsWith("storage.")) throw new Error("Update Stjarna on the device you're using: PC storage now needs its encrypted connection.");
        throw new Error("Unknown request.");
      }
    }
  };

  /** When sessions end on the PC (panic key, timeout, revoke), close their terminals too. */
  const sessionsChanged = (alive: string[]) => {
    stopBrowserRuns((from) => !alive.includes(from));
    for (const [id, t] of terms) if (!alive.includes(t.owner)) closeTerm(id);
    for (const id of [...rtc.keys()]) if (!alive.includes(id)) closeRtc(id);
    for (const id of [...captures.keys()]) if (!alive.includes(id)) closeShot(id);
    for (const id of new Set([...storagePcs.keys(), ...storageKeys.keys()])) if (!alive.includes(id)) closeStorage(id);
  };
  const closeAll = () => {
    offTool?.();
    stopBrowserRuns(() => true);
    for (const id of [...terms.keys()]) closeTerm(id);
    for (const id of [...rtc.keys()]) closeRtc(id);
    for (const id of [...captures.keys()]) closeShot(id);
    for (const id of new Set([...storagePcs.keys(), ...storageKeys.keys()])) closeStorage(id);
  };
  return { handle, sessionsChanged, closeAll };
}
