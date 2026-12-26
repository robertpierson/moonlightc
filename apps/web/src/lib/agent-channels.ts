"use client";

import { useSyncExternalStore } from "react";
import { readInbox, writeInbox } from "./inbox";

/** A separate conversation with the Agent for one subject (a move, a trip, a project). Kept on this device. */
export interface Channel {
  id: string;
  name: string;
  createdAt: number;
}

const KEY = "moonc:agent-channels";
const listeners = new Set<() => void>();
let cache: Channel[] | undefined;
const EMPTY: Channel[] = [];

export function readChannels(): Channel[] {
  if (cache) return cache;
  try {
    cache = (JSON.parse(localStorage.getItem(KEY) ?? "[]") as Channel[]) ?? [];
  } catch {
    cache = [];
  }
  return cache;
}
function write(c: Channel[]) {
  cache = c;
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {}
  listeners.forEach((l) => l());
}
export const useChannels = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    readChannels,
    () => EMPTY,
  );

export function addChannel(name: string) {
  const n = name.trim().slice(0, 40);
  if (!n) return;
  const found = readChannels().find((c) => c.name.toLowerCase() === n.toLowerCase());
  if (found) return found;
  const c = { id: crypto.randomUUID(), name: n, createdAt: Date.now() };
  write([...readChannels(), c]);
  return c;
}

/** Remove a channel and its messages. Its tasks stay in Tasks. */
export function removeChannel(id: string) {
  write(readChannels().filter((c) => c.id !== id));
  writeInbox(readInbox().filter((m) => m.channel !== id));
}
