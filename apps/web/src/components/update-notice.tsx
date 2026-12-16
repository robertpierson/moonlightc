"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { desktop } from "../lib/desktop";

const MINE = process.env.NEXT_PUBLIC_BUILD_ID;
const EVERY = 30 * 60_000;

/** True when the server is on a different release than this tab. */
export const isOutdated = (mine: string | undefined, live: string | undefined) => !!mine && !!live && mine !== live;

/**
 * The web app is often left open for days (an installed app on a PC), so fixes would never show up.
 * Every half hour, and when you come back to the tab, check for a newer release and offer a reload.
 * The desktop app updates itself, so it's left out.
 */
export function UpdateNotice() {
  useEffect(() => {
    if (!MINE || desktop()) return;
    let last = Date.now();
    let told = false;
    const check = async () => {
      if (told || document.hidden || Date.now() - last < EVERY) return;
      last = Date.now();
      const live = await fetch("/api/version", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ build?: string }>) : undefined))
        .catch(() => undefined);
      if (!isOutdated(MINE, live?.build)) return;
      told = true;
      toast("MoonlightC has an update.", {
        description: "Reload to get the latest fixes. Your chats are saved.",
        duration: Infinity,
        action: { label: "Reload", onClick: () => location.reload() },
      });
    };
    const timer = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return null;
}
