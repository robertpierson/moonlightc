"use client";

import type { UIMessage, UIMessageChunk } from "ai";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { getState, updateNow } from "./store";

// Chat with a small AI that runs inside the browser (WebGPU), so a first-time visitor can start with no key and no
// account. The model downloads once (the browser keeps it) and nothing typed leaves this device.
// The engine is WebLLM, loaded from a CDN only when someone turns this on, so it costs nothing for everyone else.

export const ON_DEVICE_CONN = "on-device";
export const ON_DEVICE_PROVIDER = "browser";
const WEBLLM_URL = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm";

export const ON_DEVICE_MODELS = [
  { id: "Llama-3.2-1B-Instruct-q4f16_1-MLC", name: "Llama 3.2 1B · on this device", size: "about 0.9 GB" },
  { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", name: "Qwen 2.5 1.5B · on this device, smarter", size: "about 1.6 GB" },
  { id: "SmolLM2-360M-Instruct-q4f16_1-MLC", name: "SmolLM2 360M · on this device, fastest", size: "about 0.4 GB" },
] as const;

const BIG = ON_DEVICE_MODELS[0];
const SMALLEST = ON_DEVICE_MODELS[2];

/**
 * Which on-device model to start with. Phones and low-memory computers get the smallest one: it downloads
 * in a fraction of the time and doesn't run out of graphics memory. Everyone else gets the 1B model.
 */
export function pickStarter(d: { memoryGB?: number; coarse: boolean; width: number }) {
  const light = (d.memoryGB !== undefined && d.memoryGB <= 4) || (d.coarse && d.width < 820);
  return light ? SMALLEST : BIG;
}

export function starterModel() {
  if (typeof window === "undefined") return BIG;
  const memoryGB = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const coarse = !!window.matchMedia?.("(pointer: coarse)").matches;
  return pickStarter({ memoryGB, coarse, width: window.innerWidth });
}

/** Errors that mean the model was too big for this device's graphics memory. */
export const tooBig = (m: string) => /device.*lost|out of memory|OOM|allocate/i.test(m);

const SYSTEM =
  "You are MoonlightC's on-device assistant: a small AI model running privately in the user's web browser. " +
  "Answer clearly and briefly. If a question needs current events, long code, or careful multi-step reasoning, " +
  "give your best short answer and mention that a stronger free cloud model (Connect a model) will do better.";

type Engine = {
  chat: { completions: { create(req: unknown): Promise<AsyncIterable<{ choices: { delta?: { content?: string } }[] }>> } };
  interruptGenerate(): void;
  unload?(): Promise<void>;
};
type WebLLM = { CreateMLCEngine(id: string, cfg: { initProgressCallback?: (p: { progress: number; text: string }) => void }): Promise<Engine> };

export type OnDeviceState = { status: "idle" | "loading" | "ready" | "error"; model?: string; progress: number; error?: string };
let state: OnDeviceState = { status: "idle", progress: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<OnDeviceState>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
export const useOnDevice = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => state,
    () => state,
  );

declare global {
  interface Window {
    /** Tests put a fake engine here (CI browsers have no GPU). */
    __mooncWebLLM?: WebLLM;
  }
}

/** Quick check for showing the option at all; `canRunOnDevice` does the real check. */
export const mightRunOnDevice = () => typeof window !== "undefined" && (!!window.__mooncWebLLM || "gpu" in navigator);

export async function canRunOnDevice() {
  if (window.__mooncWebLLM) return true;
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return false;
  return !!(await gpu.requestAdapter().catch(() => null));
}

let support: "unknown" | "yes" | "no" = "unknown";
const supportSubs = new Set<() => void>();
function checkSupport() {
  if (support !== "unknown") return;
  if (!mightRunOnDevice()) {
    support = "no";
    return;
  }
  void canRunOnDevice().then((ok) => {
    support = ok ? "yes" : "no";
    supportSubs.forEach((f) => f());
  });
}

/**
 * Whether to offer the on-device AI. Some browsers have WebGPU but no usable graphics chip
 * (a server, an old laptop), so the offer only stays once the browser confirms a chip.
 * Until it answers, the offer shows, since most browsers with WebGPU can run it.
 */
export function useOnDeviceOffer() {
  return useSyncExternalStore(
    (f) => {
      supportSubs.add(f);
      checkSupport();
      return () => supportSubs.delete(f);
    },
    () => (support === "no" || (support === "unknown" && !mightRunOnDevice()) ? false : true),
    () => false,
  );
}

async function webllm(): Promise<WebLLM> {
  if (window.__mooncWebLLM) return window.__mooncWebLLM;
  const url = WEBLLM_URL; // loaded at run time from the CDN, never bundled
  return import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url) as Promise<WebLLM>;
}

let engine: Promise<Engine> | undefined;
let engineModel = "";

function load(model: string): Promise<Engine> {
  if (engine && engineModel === model) return engine;
  const old = engine;
  engineModel = model;
  set({ status: "loading", model, progress: 0, error: undefined });
  engine = (async () => {
    await old?.then((e) => e.unload?.()).catch(() => {});
    const lib = await webllm();
    const e = await lib.CreateMLCEngine(model, { initProgressCallback: (p) => set({ progress: Math.max(0, Math.min(1, p.progress)) }) });
    set({ status: "ready", progress: 1 });
    return e;
  })();
  engine.catch((err: unknown) => {
    engine = undefined;
    engineModel = "";
    set({ status: "error", error: friendly(err) });
  });
  return engine;
}

function friendly(err: unknown) {
  const m = err instanceof Error ? err.message : String(err);
  if (m.startsWith("This browser") || m.startsWith("The on-device") || m.startsWith("This device")) return m;
  if (tooBig(m)) return "This device ran out of graphics memory. Pick the fastest on-device model, or connect a free cloud model.";
  if (/fetch|network|Failed to load/i.test(m)) return "The on-device model couldn't download. Check your connection and try again.";
  return `The on-device model couldn't start: ${m}`;
}

/** Turn on chat with no key: adds "On this device" to the model picker, picks it, and starts the download. */
export async function startOnDevice(): Promise<boolean> {
  if (!(await canRunOnDevice())) return false;
  const models = ON_DEVICE_MODELS.map((m) => ({ id: m.id, name: m.name }));
  const starter = starterModel();
  updateNow((s) => ({
    ...s,
    connections: s.connections.some((c) => c.id === ON_DEVICE_CONN)
      ? s.connections
      : [...s.connections, { id: ON_DEVICE_CONN, providerId: ON_DEVICE_PROVIDER, label: "On this device (free, private)", apiKey: "", models, addedAt: Date.now() }],
    lastModel: { connectionId: ON_DEVICE_CONN, modelId: starter.id },
  }));
  void loadOrShrink(starter.id).catch(() => {});
  return true;
}

export const onDeviceOn = () => getState().connections.some((c) => c.id === ON_DEVICE_CONN);

// A 1B model has a 4,096-token window: keep the newest messages that fit (roughly 4 characters a token).
const BUDGET = 9000;
export function fitHistory(messages: { role: string; content: string }[]) {
  const out: typeof messages = [];
  let used = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const c = m.content.length > BUDGET ? m.content.slice(-BUDGET) : m.content;
    if (used + c.length > BUDGET && out.length) break;
    used += c.length;
    out.unshift({ ...m, content: c });
  }
  while (out.length && out[0].role === "assistant") out.shift();
  return out;
}

/**
 * Load the model; if it's too big for this device's graphics memory, switch to the smallest one once,
 * remember that choice and say so, instead of leaving the person with an error.
 */
const tooBigHere = new Set<string>();
async function loadOrShrink(modelId: string) {
  if (tooBigHere.has(modelId)) return load(SMALLEST.id);
  try {
    return await load(modelId);
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    if (modelId === SMALLEST.id || !tooBig(m)) throw err;
    tooBigHere.add(modelId);
    updateNow((s) => ({ ...s, lastModel: { connectionId: ON_DEVICE_CONN, modelId: SMALLEST.id } }));
    toast("This device ran low on graphics memory, so I switched to the fastest on-device AI.");
    return load(SMALLEST.id);
  }
}

/** A reply from the on-device model, streamed in the AI SDK's format. */
export function onDeviceStream(modelId: string, messages: UIMessage[], signal?: AbortSignal): ReadableStream<UIMessageChunk> {
  return new ReadableStream<UIMessageChunk>({
    async start(ctl) {
      const id = `device-${crypto.randomUUID()}`;
      ctl.enqueue({ type: "start" });
      ctl.enqueue({ type: "text-start", id });
      try {
        if (!(await canRunOnDevice())) throw new Error("This browser can't run AI on the device. Connect a free cloud model instead.");
        const e = await loadOrShrink(modelId);
        const plain = fitHistory(
          messages
            .filter((m) => m.role === "user" || m.role === "assistant")
            .map((m) => ({ role: m.role, content: m.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n") }))
            .filter((m) => m.content),
        );
        const onAbort = () => e.interruptGenerate();
        signal?.addEventListener("abort", onAbort);
        try {
          const chunks = await e.chat.completions.create({ messages: [{ role: "system", content: SYSTEM }, ...plain], stream: true, temperature: 0.7 });
          for await (const c of chunks) {
            if (signal?.aborted) break;
            const delta = c.choices[0]?.delta?.content;
            if (delta) ctl.enqueue({ type: "text-delta", id, delta });
          }
        } finally {
          signal?.removeEventListener("abort", onAbort);
        }
      } catch (err) {
        ctl.enqueue({ type: "error", errorText: friendly(err) });
      }
      ctl.enqueue({ type: "text-end", id });
      ctl.enqueue({ type: "finish" });
      ctl.close();
    },
  });
}
