"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { CodeProject } from "./code";

// Code projects live in IndexedDB on this device (they can be far bigger than localStorage allows),
// and follow the signed-in account through Supabase (see syncCode below).

let projects: CodeProject[] = [];
let loading: Promise<void> | undefined;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
/** Called whenever this device changes a project, so sync can push it. */
export const onCodeChange = (f: () => void) => (subs.add(f), () => void subs.delete(f));

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("moonc-code", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("projects", { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const req = fn(d.transaction("projects", mode).objectStore("projects"));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const sorted = (list: CodeProject[]) => [...list].sort((a, b) => b.updatedAt - a.updatedAt);

const load = () =>
  (loading ??= (async () => {
    projects = sorted((await run("readonly", (s) => s.getAll())) as CodeProject[]);
    emit();
  })());

// Another window saved or deleted a project: read them again, so an old copy here never overwrites newer work.
const windows = typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("moonc:code");
windows?.addEventListener("message", () => {
  if (!loading) return;
  loading = undefined;
  void load();
});

const DELETED = "moonc:code-deleted";
const deletedIds = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(DELETED) ?? "{}");
  } catch {
    return {};
  }
};

export async function saveProject(p: CodeProject) {
  p = { ...p, updatedAt: Math.max(Date.now(), p.updatedAt + 1) }; // every save counts as a change for sync
  projects = [p, ...projects.filter((x) => x.id !== p.id)];
  emit();
  await run("readwrite", (s) => s.put(p));
  windows?.postMessage(0);
}

export async function deleteProject(id: string) {
  projects = projects.filter((x) => x.id !== id);
  localStorage.setItem(DELETED, JSON.stringify({ ...deletedIds(), [id]: Date.now() }));
  emit();
  await run("readwrite", (s) => s.delete(id));
  windows?.postMessage(0);
}

/** Put back a project that was just deleted (the Undo on "Deleted …"). */
export async function restoreProject(p: CodeProject) {
  const gone = deletedIds();
  delete gone[p.id];
  localStorage.setItem(DELETED, JSON.stringify(gone));
  await saveProject(p);
}

/** Delete a project and offer Undo, instead of asking "are you sure?" first. */
export async function deleteProjectWithUndo(id: string) {
  const p = getProject(id);
  if (!p) return;
  await deleteProject(id);
  toast(`Deleted ${p.name}.`, { action: { label: "Undo", onClick: () => void restoreProject(p) } });
}

export const getProject = (id: string) => projects.find((p) => p.id === id);

export function useCodeProjects() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      load();
      return () => subs.delete(f);
    },
    () => projects,
    () => projects,
  );
}

// ---- Account sync -------------------------------------------------------------------------------

export interface RemoteProject {
  id: string;
  data: CodeProject | null;
  updated_at: string;
  deleted_at: string | null;
}

export interface CodeSyncMeta {
  /** Highest server updated_at seen. */
  cursor?: string;
  /** Per project: the updatedAt this device last sent or received, so unchanged projects aren't re-sent. */
  synced: Record<string, number>;
}

/** Applies pulled rows: newer copies win, deletions remove older local copies. Pure, for tests. */
export function mergeRemote(local: CodeProject[], rows: RemoteProject[], meta: CodeSyncMeta) {
  const byId = new Map(local.map((p) => [p.id, p]));
  const synced = { ...meta.synced };
  const put: CodeProject[] = [];
  const del: string[] = [];
  let cursor = meta.cursor;
  for (const r of rows) {
    if (!cursor || r.updated_at > cursor) cursor = r.updated_at;
    const mine = byId.get(r.id);
    if (r.deleted_at || !r.data) {
      if (mine && mine.updatedAt <= Date.parse(r.deleted_at ?? r.updated_at)) {
        byId.delete(r.id);
        del.push(r.id);
      }
      delete synced[r.id];
    } else if (!mine || r.data.updatedAt > mine.updatedAt) {
      byId.set(r.id, r.data);
      put.push(r.data);
      synced[r.id] = r.data.updatedAt;
    } else if (r.data.updatedAt === mine.updatedAt) synced[r.id] = mine.updatedAt;
  }
  return { projects: sorted([...byId.values()]), put, del, meta: { cursor, synced } };
}

/** Projects this device changed since the last sync. */
export const changedSince = (local: CodeProject[], meta: CodeSyncMeta) => local.filter((p) => meta.synced[p.id] !== p.updatedAt);

/** Keeps a row under the database's 8 MB cap: undo history goes first, it's the easiest to lose. */
export function forUpload(p: CodeProject): CodeProject {
  const full = JSON.stringify(p).length;
  return full <= 6_000_000 ? p : { ...p, history: [] };
}

export interface CodeSyncBackend {
  pull(since?: string): Promise<RemoteProject[]>;
  push(p: CodeProject): Promise<void>;
  remove(id: string, at: string): Promise<void>;
}

/** One round: pull from the account, then push what this device changed. Returns the new meta. */
export async function syncCode(b: CodeSyncBackend, meta: CodeSyncMeta): Promise<CodeSyncMeta> {
  await load();
  const m = mergeRemote(projects, await b.pull(meta.cursor), meta);
  if (m.put.length || m.del.length) {
    projects = m.projects;
    for (const p of m.put) await run("readwrite", (s) => s.put(p));
    for (const id of m.del) await run("readwrite", (s) => s.delete(id));
    emit();
  }
  meta = m.meta;
  for (const p of changedSince(projects, meta)) {
    await b.push(forUpload(p));
    meta = { ...meta, synced: { ...meta.synced, [p.id]: p.updatedAt } };
  }
  const gone = deletedIds();
  for (const [id, at] of Object.entries(gone)) {
    await b.remove(id, new Date(at).toISOString());
    delete gone[id];
    localStorage.setItem(DELETED, JSON.stringify(gone));
    const synced = { ...meta.synced };
    delete synced[id];
    meta = { ...meta, synced };
  }
  return meta;
}
