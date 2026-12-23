"use client";

import { useSyncExternalStore } from "react";
import type { HubTask } from "./hub-tasks";

/** One message in the Agent thread. Kept on this device only. */
export interface InboxMessage {
  id: string;
  from: "you" | "moonc";
  text: string;
  at: number;
  /** Tasks this reply added, shown under it. */
  added?: string[];
}

const KEY = "moonc:inbox";
const MAX = 200;
const listeners = new Set<() => void>();
let cache: InboxMessage[] | undefined;
const EMPTY: InboxMessage[] = [];

export function readInbox(): InboxMessage[] {
  if (cache) return cache;
  try {
    cache = (JSON.parse(localStorage.getItem(KEY) ?? "[]") as InboxMessage[]) ?? [];
  } catch {
    cache = [];
  }
  return cache;
}
export function writeInbox(msgs: InboxMessage[]) {
  cache = msgs.slice(-MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Storage full: the thread still works until the page closes.
  }
  listeners.forEach((l) => l());
}
export const postInbox = (m: Omit<InboxMessage, "id" | "at">) => writeInbox([...readInbox(), { ...m, id: crypto.randomUUID(), at: Date.now() }]);
export const useInbox = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    readInbox,
    () => EMPTY,
  );

/** What the model is told before each reply: who it is, today's date and your list. */
export function inboxPrompt(tasks: HubTask[], now: Date, call?: { seeing: boolean }) {
  const open = tasks.filter((t) => !t.done);
  const list = open.length ? open.map((t) => `- ${t.text}${t.due ? ` (due ${t.due.replace("T", " ")})` : ""}`).join("\n") : "(empty)";
  return `You are MoonlightC, this person's own agent. It's ${now.toLocaleString([], { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}.\nTheir task list:\n${list}\n\nReply briefly and plainly, like a capable assistant texting back. Read web pages when it helps, if you have the tools. You can't send, buy or sign anything. When they ask you to remember, remind them or add something to do, end your reply with one line per item, each starting with "TASK:" then the thing and its time, for example "TASK: call mom tomorrow 5pm".${call ? `\n\nYou are on a live voice call. Everything you write is read aloud, so answer in one to three short spoken sentences, with no lists, links, markdown or emoji.${call.seeing ? " The pictures are frames from their camera, taken while they spoke, oldest first. Treat them as what you can see right now." : ""}` : ""}`;
}

/** Splits a reply into the text to show and the tasks it asked to add ("TASK: ..." lines). */
export function takeTasks(reply: string): { text: string; tasks: string[] } {
  const tasks: string[] = [];
  const text = reply
    .split("\n")
    .filter((line) => {
      const m = /^\s*[-*]?\s*TASK:\s*(.+)$/i.exec(line);
      if (m) tasks.push(m[1].trim());
      return !m;
    })
    .join("\n")
    .trim();
  return { text, tasks: tasks.filter(Boolean) };
}
