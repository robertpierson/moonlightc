"use client";

import { canTranscribe } from "@moonc/core";
import { desktop } from "./desktop";
import type { SavedConnection as Connection } from "./store";
import { silenceCheck, utterance } from "./voice";

type Recognition = { start(): void; abort(): void; onstart: (() => void) | null; lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const Recognizer = () => {
  // The desktop app has the speech objects but no speech service behind them, so there it needs a Whisper key.
  if (typeof window === "undefined" || desktop()) return undefined;
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** The connection that can turn a recording into text (OpenAI or Groq), if there is one. */
export const whisperOf = (connections: Connection[]) => connections.find((c) => canTranscribe(c.providerId));
/** Whether this device can hear you: the browser's own speech service, or a Whisper key. */
export const canListen = (whisper?: Connection) => typeof speechSynthesis !== "undefined" && (!!Recognizer() || !!whisper);

export interface Listening {
  /** What was said; "" when nothing was. Rejects with a message to show when listening can't work. */
  said: Promise<string>;
  /** Lets go of the microphone; `said` then resolves to "". */
  stop(): void;
}

const BLOCKED = "Allow the microphone to talk.";

/** Listens for one turn: until a short pause after you speak. */
export function listenOnce(whisper: Connection | undefined, on: { start?: () => void; heard?: () => void; partial?: (text: string) => void } = {}): Listening {
  const R = Recognizer();
  return R ? recognize(new R(), on) : record(whisper, on);
}

function recognize(r: Recognition, on: Parameters<typeof listenOnce>[1] = {}): Listening {
  let stopped = false;
  const said = new Promise<string>((resolve, reject) => {
    let heard = "";
    r.lang = navigator.language || "en-US";
    r.interimResults = !!on.partial;
    r.continuous = false;
    r.onresult = (e) => {
      heard = Array.from(e.results, (x) => x[0]?.transcript ?? "").join(" ").trim();
      if (!stopped) on.partial?.(heard);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") reject(new Error(BLOCKED));
    };
    r.onend = () => {
      if (heard && !stopped) on.heard?.();
      resolve(stopped ? "" : heard);
    };
    r.onstart = () => on.start?.();
    try {
      r.start();
    } catch {
      resolve("");
    }
  });
  return { said, stop: () => ((stopped = true), r.abort()) };
}

// Record until a short pause after speaking (or 30 s), then transcribe with the person's own key.
function record(whisper: Connection | undefined, on: Parameters<typeof listenOnce>[1] = {}): Listening {
  let stopped = false;
  let end = () => {};
  const run = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => {
      throw new Error(BLOCKED);
    });
    if (stopped) return stream.getTracks().forEach((t) => t.stop()), "";
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const recorder = new MediaRecorder(stream);
    end = () => recorder.state !== "inactive" && recorder.stop();
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const started = performance.now();
    let lastSpeech: number | undefined;
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const h = silenceCheck(samples, performance.now() - started, lastSpeech);
      lastSpeech = h.lastSpeech;
      if (h.stop) end();
    }, 100);
    const finished = new Promise<void>((r) => (recorder.onstop = () => r()));
    recorder.start();
    on.start?.();
    await finished;
    // Let go of the mic between turns.
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    void audio.close();
    if (stopped || lastSpeech === undefined) return "";
    on.heard?.();
    const form = new FormData();
    form.set("audio", new Blob(chunks, { type: recorder.mimeType }), "speech.webm");
    form.set("connection", JSON.stringify({ providerId: whisper?.providerId, apiKey: whisper?.apiKey }));
    const res = await fetch("/api/transcribe", { method: "POST", body: form }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { text?: string; error?: string } | undefined;
    if (stopped) return "";
    // A bad key or no connection would fail every turn, so the caller stops and says why.
    if (!res?.ok) throw new Error(data?.error ?? "Couldn't transcribe that. Try again.");
    return data?.text?.trim() ?? "";
  };
  return { said: run(), stop: () => ((stopped = true), end()) };
}

/** Reading a reply aloud: code and markdown symbols aren't spoken. */
export const speakable = (t: string) =>
  t
    .replace(/```[\s\S]*?```/g, " (code in the chat) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_#>|~]/g, "")
    .slice(0, 4000);

/**
 * The finished sentences at the start of a reply that is still being written, and what's left. "TASK:" lines are
 * instructions to the app, so they're dropped and never spoken.
 */
export function takeSentences(buf: string): { say: string[]; rest: string } {
  const say: string[] = [];
  for (;;) {
    const task = /^\s*[-*]?\s*(?:TASK|JOB|REPEAT|REMEMBER):[^\n]*(\n|$)/i.exec(buf);
    if (task) {
      if (!task[1]) return { say, rest: buf }; // the line is still being written
      buf = buf.slice(task[0].length);
      continue;
    }
    const m = /^[\s\S]*?(?:[.!?…](?=\s)|\n)/.exec(buf);
    if (!m) return { say, rest: buf };
    if (m[0].trim()) say.push(m[0].trim());
    buf = buf.slice(m[0].length);
  }
}

/** Speaks a reply while it's still being written, a sentence at a time. */
export function speaker(onStart: () => void) {
  let buf = "";
  let ended = false;
  let left = 0;
  let quiet = 0;
  let finish = () => {};
  // Held here because Chrome can drop an utterance (and its end event) that nothing refers to.
  const lines: SpeechSynthesisUtterance[] = [];
  const check = () => ended && left === 0 && finish();
  const done = new Promise<void>((resolve) => {
    // A device with no voices never says it finished, so silence for a while counts as the end.
    const watch = setInterval(() => {
      quiet = speechSynthesis.speaking || speechSynthesis.pending ? 0 : quiet + 1;
      if (ended && quiet >= 5) finish();
    }, 400);
    finish = () => (clearInterval(watch), resolve());
  });
  const line = (text: string) => {
    const t = speakable(text).trim();
    if (!t) return;
    const u = utterance(t);
    left++;
    quiet = 0;
    u.onstart = onStart;
    u.onend = u.onerror = () => (left--, check());
    lines.push(u);
    speechSynthesis.speak(u);
  };
  return {
    add(delta: string) {
      const { say, rest } = takeSentences(buf + delta);
      buf = rest;
      say.forEach(line);
    },
    /** The reply is complete: say what's left. */
    end() {
      takeSentences(`${buf}\n`).say.forEach(line);
      buf = "";
      ended = true;
      check();
    },
    /** Cut it off now. */
    cancel() {
      ended = true;
      speechSynthesis.cancel();
      finish();
    },
    done,
  };
}
