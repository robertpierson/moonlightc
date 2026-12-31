"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

// A reply (or a download) goes on when you leave its screen. Screens inside <Kept> are drawn by <KeptHost> at the top
// of the app, into a box of their own that <Kept> only puts in place. Leaving takes the box off the page. The screen
// itself stays for as long as it's busy (useKeepGoing), and coming back puts the same one back.

type Entry = { node: ReactNode; box: HTMLElement; slot?: HTMLElement; keep?: boolean };
const entries = new Map<string, Entry>();
let list: { id: string; node: ReactNode; box: HTMLElement }[] = [];
const none: typeof list = [];
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

function tidy() {
  for (const [id, e] of entries) if (!e.slot && !e.keep) entries.delete(id);
  list = [...entries].map(([id, { node, box }]) => ({ id, node, box }));
  listeners.forEach((l) => l());
}

export function KeptHost() {
  const all = useSyncExternalStore(subscribe, () => list, () => none);
  // The app itself closes: nothing is left to show an answer.
  useEffect(() => () => (entries.forEach((e) => (e.keep = false)), tidy()), []);
  return all.map((e) => <Fragment key={e.id}>{createPortal(e.node, e.box)}</Fragment>);
}

/** Shows a screen that may go on after you leave it. One id is one screen, wherever it's shown. */
export function Kept({ id, children }: { id: string; children: ReactNode }) {
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let e = entries.get(id);
    if (!e) {
      const box = document.createElement("div");
      box.className = "contents";
      entries.set(id, (e = { node: children, box }));
    }
    e.node = children;
    if (e.slot !== slot.current) {
      e.slot = slot.current!;
      e.slot.append(e.box);
    }
    tidy();
  });
  useLayoutEffect(() => {
    const mine = slot.current;
    return () => {
      const e = entries.get(id);
      if (!e || e.slot !== mine) return;
      e.slot = undefined;
      e.box.remove();
      // Moving to another place on the page fills it again right away.
      queueMicrotask(tidy);
    };
  }, [id]);
  return <div ref={slot} className="contents" />;
}

/** Lets go of screens nobody can come back to, like a chat you deleted. */
export function dropKept(gone: (id: string) => boolean) {
  for (const [id, e] of entries) if (!e.slot && gone(id)) e.keep = false;
  tidy();
}

/**
 * Keeps the screen in <Kept id> while it's busy. When it's done, or needs you, and you're somewhere else, a note says
 * so and opens it. Returns whether you're somewhere else.
 */
export function useKeepGoing({ id, busy, stay, title, error, asks, onOpen, stop }: {
  id: string;
  busy: boolean;
  /** Keep it when it's done too: something on it would be lost. */
  stay?: boolean;
  /** Names it in the note. Without one there is no note. */
  title?: string;
  error?: string;
  /** What it waits for your OK on. */
  asks?: string;
  onOpen?: () => void;
  /** Ends the work when the screen really goes away. */
  stop?: () => unknown;
}) {
  const away = useSyncExternalStore(subscribe, () => !!entries.get(id) && !entries.get(id)!.slot, () => false);
  const name = title ?? "The AI";
  const now = useRef({ away, onOpen, stop, title });
  useEffect(() => {
    now.current = { away, onOpen, stop, title };
  });
  const keep = (on: boolean) => {
    const e = entries.get(id);
    if (!e || !!e.keep === on) return;
    e.keep = on;
    tidy();
  };
  const worked = useRef(false);
  const waits = !!asks;
  useEffect(() => {
    if (busy || waits) {
      worked.current ||= busy;
      return keep(true);
    }
    const missed = worked.current && now.current.away;
    // Between two steps of one answer it looks done for a moment, so wait before letting go.
    const t = setTimeout(() => {
      worked.current = false;
      const { away, title, onOpen } = now.current;
      if (missed && away && title) {
        const open = { id: `done:${id}`, action: { label: "Open", onClick: () => onOpen?.() } };
        if (error) toast.error(`${title} stopped: ${error}`, open);
        else toast.success(`${title} is ready`, open);
      }
      keep(!!error || !!stay);
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `keep` only uses the id
  }, [busy, waits, error, stay, id]);

  useEffect(() => {
    if (!asks || !away) return;
    const t = toast(`${name} needs your OK to ${asks}`, { duration: Infinity, action: { label: "Open", onClick: () => now.current.onOpen?.() } });
    return () => void toast.dismiss(t);
  }, [asks, away, name]);

  // Nobody can read the answer any more, so it stops costing tokens.
  useEffect(() => () => void now.current.stop?.(), []);
  return away;
}
