"use client";

import { useSyncExternalStore } from "react";
import type { Note } from "./compact";
import { readInbox, writeInbox } from "./inbox";
import { onOtherWindow } from "./other-windows";

/** A separate conversation with the Agent for one subject (a move, a trip, a project). Kept on this device. */
export interface Channel {
  id: string;
  name: string;
  createdAt: number;
  /** Not named yet: the first thing you say becomes its name. */
  fresh?: boolean;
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

/** A new chat, or the one you opened and never used. */
export function newChannel() {
  const unused = readChannels().find((c) => c.fresh);
  if (unused) return unused;
  const c: Channel = { id: crypto.randomUUID(), name: "New chat", createdAt: Date.now(), fresh: true };
  write([...readChannels(), c]);
  return c;
}

/** Names a new chat after the first thing you say in it. */
export function nameChannel(id: string, said: string) {
  const line = said.trim().split("\n")[0];
  const name = line.length > 40 ? line.slice(0, 40).replace(/\s+\S*$/, "") : line;
  write(readChannels().map((c) => (c.id === id && c.fresh ? { id: c.id, name: name || c.name, createdAt: c.createdAt } : c)));
}

/** The short note standing in for a chat's older messages (see compact.ts), by chat. */
const NOTES_KEY = "moonc:orbit-notes";
export function readNotes(): Record<string, Note> {
  try {
    return (JSON.parse(localStorage.getItem(NOTES_KEY) ?? "{}") as Record<string, Note>) ?? {};
  } catch {
    return {};
  }
}
export function writeNote(channel: string | undefined, note?: Note) {
  const notes = readNotes();
  if (note) notes[channel ?? "main"] = note;
  else delete notes[channel ?? "main"];
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  } catch {}
}

/** Remove a channel and its messages. Its tasks stay in Tasks. */
export function removeChannel(id: string) {
  write(readChannels().filter((c) => c.id !== id));
  writeInbox(readInbox().filter((m) => m.channel !== id));
  writeNote(id);
}

/** What the Agent tab has open. The sidebar and the conversation both read it. The channel is remembered. */
export interface AgentPlace {
  channel?: string;
  task?: string;
  /** Phones show one side at a time. */
  pane?: "talk" | "tasks" | "calendar" | "mail";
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
