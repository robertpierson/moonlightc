"use client";

import type { State } from "./store";

// When this site's ~5 MB of localStorage fills up, the chats are saved there without their big pictures and PDFs
// (store.ts slimForStorage). The whole copy goes here, in IndexedDB, which has far more room, so nothing is lost.
const DB = "moonc-full";
const STORE = "copy";
const KEY = "v1";
/** The text that stands in for a file the small copy couldn't keep. */
export const NOT_KEPT = "wasn't kept: this device's storage was full.)";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = d.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? req.error);
    });
  } finally {
    d.close();
  }
}

/** Keep the whole state (the copy in localStorage carries the same stamp). True when it was saved. */
export async function saveFullCopy(stamp: number, json: string): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  try {
    await run("readwrite", (s) => s.put({ stamp, json }, KEY));
    return true;
  } catch {
    return false;
  }
}

export async function loadFullCopy(): Promise<{ stamp: number; json: string } | undefined> {
  if (typeof indexedDB === "undefined") return undefined;
  try {
    return (await run("readonly", (s) => s.get(KEY))) as { stamp: number; json: string } | undefined;
  } catch {
    return undefined;
  }
}

export async function clearFullCopy() {
  if (typeof indexedDB === "undefined") return;
  await run("readwrite", (s) => s.delete(KEY)).catch(() => {});
}

/** Put back the files the small copy left out, chat by chat and message by message; nothing else changes. */
export function restoreFiles(now: State, full: State): State {
  const fill = <C extends State["chats"][number]>(list: C[] | undefined, from: C[] | undefined): C[] | undefined => {
    if (!list || !from) return list;
    const byId = new Map(from.map((c) => [c.id, c]));
    return list.map((c) => {
      const f = byId.get(c.id);
      if (!f) return c;
      let changed = false;
      const messages = c.messages.map((m, i) => {
        const fm = f.messages[i];
        if (!fm || fm.id !== m.id) return m;
        const parts = m.parts.map((p, j) => {
          const fp = fm.parts[j];
          if (p.type === "text" && p.text.endsWith(NOT_KEPT) && fp?.type === "file") {
            changed = true;
            return fp;
          }
          return p;
        });
        return parts.some((p, j) => p !== m.parts[j]) ? { ...m, parts } : m;
      });
      return changed ? { ...c, messages } : c;
    });
  };
  return { ...now, chats: fill(now.chats, full.chats) ?? now.chats, trash: fill(now.trash, full.trash) };
}
