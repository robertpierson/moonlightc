"use client";

import type { UIMessage, UIMessageChunk } from "ai";
import { useSyncExternalStore } from "react";
import { getState } from "./store";

// The running count of tokens you've used on this device. Every reply passes through meterTokens, from chats, code
// projects and Orbit alike. While one is being written its tokens are counted from the letters that arrive (about four
// to a token). When it ends, the number the AI reports takes their place.

const KEY = "moonc:tokens";
type Used = { inputTokens?: number; outputTokens?: number };
type Meta = { usage?: Used; spent?: Used } | undefined;

const sum = (u?: Used) => (u?.inputTokens ?? 0) + (u?.outputTokens ?? 0);
const lettersOf = (messages: UIMessage[]) => messages.reduce((n, m) => n + m.parts.reduce((k, p) => k + (p.type === "text" ? p.text.length : 0), 0), 0);

let saved: number | undefined;
let writing = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

function stored(): number {
  try {
    const n = Number(localStorage.getItem(KEY) ?? NaN);
    if (Number.isFinite(n)) return n;
  } catch {}
  // The first time: start from what the chats on this device already add up to.
  return saved ?? getState().chats.reduce((n, c) => n + c.messages.reduce((k, m) => k + sum((m.metadata as Meta)?.usage), 0), 0);
}

export const tokensUsed = () => Math.round((saved ??= stored()) + writing);

function add(tokens: number) {
  // Read again: another window may have counted since.
  saved = stored() + tokens;
  try {
    localStorage.setItem(KEY, String(Math.round(saved)));
  } catch {}
}

/** Passes a reply on untouched and counts it as it comes in. */
export function meterTokens(stream: ReadableStream<UIMessageChunk>, sent: UIMessage[]): ReadableStream<UIMessageChunk> {
  const reader = stream.getReader();
  let est = 0;
  let real = 0;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    writing -= est;
    // No number from the AI (stopped halfway, or one that doesn't say): count the letters both ways.
    const total = real || (est ? est + lettersOf(sent) / 4 : 0);
    if (total) add(total);
    tell();
  };
  return new ReadableStream<UIMessageChunk>({
    async pull(ctl) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          end();
          return ctl.close();
        }
        const letters = value.type === "text-delta" || value.type === "reasoning-delta" ? value.delta.length : value.type === "tool-input-delta" ? value.inputTextDelta.length : 0;
        if (letters) {
          est += letters / 4;
          writing += letters / 4;
          tell();
        }
        const meta = "messageMetadata" in value ? (value.messageMetadata as Meta) : undefined;
        real = sum(meta?.usage ?? meta?.spent) || real;
        ctl.enqueue(value);
      } catch (e) {
        end();
        ctl.error(e);
      }
    },
    cancel(why) {
      end();
      return reader.cancel(why);
    },
  });
}

function subscribe(l: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    saved = undefined;
    l();
  };
  listeners.add(l);
  addEventListener("storage", other);
  return () => {
    listeners.delete(l);
    removeEventListener("storage", other);
  };
}

/** Tokens used on this device so far, going up while an AI writes. */
export const useTokensUsed = () => useSyncExternalStore(subscribe, tokensUsed, () => 0);
