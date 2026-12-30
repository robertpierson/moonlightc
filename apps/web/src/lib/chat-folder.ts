"use client";

import { useSyncExternalStore } from "react";
import { onOtherWindow } from "./other-windows";

// The folder on this PC a chat with Claude Code works in. It belongs to this PC, so it never syncs.
const KEY = "moonc:chat-folders";
const LAST = 300;
const listeners = new Set<() => void>();
let cache: Record<string, string> | undefined;
const read = () => {
  try {
    return (cache ??= (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>) ?? {});
  } catch {
    return (cache = {});
  }
};
export const chatFolder = (chatId: string): string | undefined => read()[chatId];
export function setChatFolder(chatId: string, folder?: string) {
  const { [chatId]: _old, ...rest } = read();
  // Newest last, so the oldest chats fall off first.
  cache = Object.fromEntries([...Object.entries(rest), ...(folder ? [[chatId, folder]] : [])].slice(-LAST));
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  listeners.forEach((l) => l());
}
onOtherWindow(KEY, () => {
  cache = undefined;
  listeners.forEach((l) => l());
});
export const useChatFolder = (chatId: string) =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => chatFolder(chatId),
    () => undefined,
  );

export const folderName = (f: string) => f.split(/[\\/]/).filter(Boolean).pop() ?? f;

/** Claude Code finished, so files in the folder may be different now. */
const CHANGED = "moonc:folder-changed";
export const folderChanged = () => dispatchEvent(new Event(CHANGED));
export function onFolderChanged(cb: () => void) {
  addEventListener(CHANGED, cb);
  addEventListener("focus", cb);
  return () => (removeEventListener(CHANGED, cb), removeEventListener("focus", cb));
}
