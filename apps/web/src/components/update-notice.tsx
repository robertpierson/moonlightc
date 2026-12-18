"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { desktop, type DesktopUpdate } from "../lib/desktop";

const MINE = process.env.NEXT_PUBLIC_BUILD_ID;
const EVERY = 30 * 60_000;

/** True when the server is on a different release than this tab. */
export const isOutdated = (mine: string | undefined, live: string | undefined) => !!mine && !!live && mine !== live;

/**
 * The web app is often left open for days (an installed app on a PC), so fixes would never show up.
 * Every half hour, and when you come back to the tab, check for a newer release and offer a reload.
 * The desktop app gets new versions from its own updater: it downloads one quietly, then offers a restart.
 */
export function UpdateNotice() {
  useEffect(() => {
    const u = desktop()?.update;
    if (!u) return;
    let told = "";
    const show = (s: DesktopUpdate) => {
      if (s.status !== "ready" || !s.version || told === s.version) return;
      told = s.version;
      toast(`MoonlightC ${s.version} is ready.`, {
        description: "Restart to update. Your chats are saved.",
        duration: Infinity,
        action: { label: "Restart to update", onClick: () => void u.install() },
      });
    };
    void u.status().then(show);
    return u.onStatus(show);
  }, []);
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
