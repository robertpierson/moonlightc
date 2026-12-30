import { useSyncExternalStore } from "react";
import { onOtherWindow } from "./other-windows";

/** A small value kept on this device under one name, the same in every open window. */
export function kept<T>(key: string, empty: T) {
  const listeners = new Set<() => void>();
  let cache: T | undefined;
  const tell = () => listeners.forEach((l) => l());
  const read = (): T => {
    if (cache === undefined) {
      try {
        cache = (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? empty;
      } catch {
        cache = empty;
      }
    }
    return cache;
  };
  const write = (v: T) => {
    cache = v;
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      // Storage full: it still works until the window closes.
    }
    tell();
  };
  onOtherWindow(key, () => {
    cache = undefined;
    tell();
  });
  const use = () =>
    useSyncExternalStore(
      (l) => (listeners.add(l), () => void listeners.delete(l)),
      read,
      () => empty,
    );
  return { read, write, use };
}
