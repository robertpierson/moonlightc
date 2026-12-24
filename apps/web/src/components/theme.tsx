"use client";

import { Moon, Sun } from "lucide-react";
import { ThemeProvider as NextThemes, useTheme } from "next-themes";
import { useEffect } from "react";
import { sunElevation, sunLook, sunPlace } from "@/lib/sun";
import { Button } from "@/components/ui/button";
import { fadeTheme } from "@/components/customize/look";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    // The app starts light, like the website; people can switch in Settings > Appearance.
    <NextThemes attribute="class" defaultTheme="light" enableSystem>
      <LightOnce />
      <FollowTheSun />
      <TitleBarColor />
      {children}
    </NextThemes>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" aria-label="Switch light or dark mode" onClick={() => fadeTheme(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}>
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  );
}

/** The app used to start dark. Everyone moves to the light look once; a later choice of dark is kept. */
function LightOnce() {
  const { theme, setTheme } = useTheme();
  useEffect(() => {
    const key = "moonc:light-look";
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    if (theme !== "light") setTheme("light");
  }, [theme, setTheme]);
  return null;
}

/** When "Follow the sun" is on: light by day, dimmer through dusk and dawn, dark at night (checked every few minutes). */
function FollowTheSun() {
  const { setTheme } = useTheme();
  useEffect(() => {
    const apply = () => {
      const place = sunPlace();
      const root = document.documentElement;
      if (!place) return void (root.style.filter = "");
      const look = sunLook(sunElevation(place.lat, place.lon));
      setTheme(look.mode);
      root.style.filter = look.brightness < 1 ? `brightness(${look.brightness})` : "";
    };
    apply();
    const t = setInterval(apply, 5 * 60_000);
    addEventListener("moonc:sun", apply);
    return () => {
      clearInterval(t);
      removeEventListener("moonc:sun", apply);
      document.documentElement.style.filter = "";
    };
  }, [setTheme]);
  return null;
}

/**
 * The installed app's title bar and a phone's status bar use the page's theme-color.
 * Keep it matching the background of whichever theme is on, instead of always navy.
 */
function TitleBarColor() {
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      const { backgroundColor: bg, color: fg } = getComputedStyle(document.body);
      // In the Chrome extension's side panel, the bar above the chat uses these too. Colors only, nothing private.
      if (window.parent !== window) window.parent.postMessage({ source: "moonc-look", bg, fg, accent: getComputedStyle(root).getPropertyValue("--primary").trim() }, "*");
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (!meta) return;
      if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent" && meta.content !== bg) meta.content = bg;
    };
    sync();
    // Themes switch by changing the root's class, style or data attributes.
    // The page color fades between themes, so check again once the fade is over.
    let later: ReturnType<typeof setTimeout> | undefined;
    const watch = new MutationObserver(() => {
      requestAnimationFrame(sync);
      clearTimeout(later);
      later = setTimeout(sync, 600);
    });
    watch.observe(root, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    document.body.addEventListener("transitionend", sync);
    return () => {
      watch.disconnect();
      clearTimeout(later);
      document.body.removeEventListener("transitionend", sync);
    };
  }, []);
  return null;
}
