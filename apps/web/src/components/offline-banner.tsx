"use client";

import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";

const subscribe = (on: () => void) => {
  addEventListener("online", on);
  addEventListener("offline", on);
  return () => {
    removeEventListener("online", on);
    removeEventListener("offline", on);
  };
};

/** True when the browser says there's no connection. */
export function useOffline() {
  return useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
}

/** A quiet line at the top when the connection drops, so a failed send isn't a mystery. */
export function OfflineBanner() {
  const offline = useOffline();
  if (!offline) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 border-b bg-muted px-3 py-1.5 text-sm text-muted-foreground">
      <WifiOff className="size-4" aria-hidden /> You&apos;re offline. Your chats are still here, and you can send again once you&apos;re back online.
    </div>
  );
}

/** Network failures arrive as browser jargon ("Failed to fetch"). Say what happened in plain words. */
export function networkProblem(msg: string) {
  if (!/failed to fetch|networkerror|load failed|network request failed|fetch failed|err_internet_disconnected/i.test(msg)) return undefined;
  return typeof navigator !== "undefined" && !navigator.onLine
    ? "You're offline. Reconnect, then press Retry."
    : "Couldn't reach the server. Check your connection, then press Retry.";
}
