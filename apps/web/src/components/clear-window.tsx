"use client";

import { useEffect, useSyncExternalStore } from "react";
import { desktop } from "@/lib/desktop";

const never = () => () => {};
const isClear = () => !!desktop()?.settings.clearWindow;

/** In the PC app's Clear window: lets the desktop through (globals.css) and adds the strip you drag the window by. */
export function ClearWindow() {
  const clear = useSyncExternalStore(never, isClear, () => false);
  useEffect(() => {
    if (!clear) return;
    const root = document.documentElement;
    root.dataset.clear = "";
    // Rounded corners, except when the window fills the screen.
    const fit = () => root.toggleAttribute("data-filled", outerWidth >= screen.availWidth && outerHeight >= screen.availHeight);
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [clear]);
  return clear ? <div aria-hidden className="window-strip" /> : null;
}
