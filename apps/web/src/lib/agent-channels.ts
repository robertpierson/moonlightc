"use client";

import { useSyncExternalStore } from "react";
import { readInbox, writeInbox } from "./inbox";
import { onOtherWindow } from "./other-windows";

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

onOtherWindow(KEY, () => {
  cache = undefined;
  listeners.forEach((l) => l());
});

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

/** What the Agent tab has open. The sidebar and the conversation both read it. The channel is remembered. */
export interface AgentPlace {
  channel?: string;
  task?: string;
  /** Phones show one side at a time. */
  pane?: "talk" | "tasks";
}
const PLACE_KEY = "moonc:agent-channel";
const NOWHERE: AgentPlace = {};
const placeListeners = new Set<() => void>();
let place: AgentPlace | undefined;
const readPlace = () => (place ??= { channel: localStorage.getItem(PLACE_KEY) || undefined });
export function openInAgent(p: AgentPlace) {
  place = { ...readPlace(), ...p };
  try {
    if (place.channel) localStorage.setItem(PLACE_KEY, place.channel);
    else localStorage.removeItem(PLACE_KEY);
  } catch {}
  placeListeners.forEach((l) => l());
}
export const useAgentPlace = () =>
  useSyncExternalStore(
    (l) => (placeListeners.add(l), () => placeListeners.delete(l)),
    readPlace,
    () => NOWHERE,
  );
