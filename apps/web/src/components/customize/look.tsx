"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { sunPlace } from "@/lib/sun";
import { desktop } from "@/lib/desktop";
import { loadBackdrop } from "@/lib/backdrop-file";
import { runEffect } from "./effects";
import { toast } from "sonner";
import { cssTheme, DEFAULT_LOOK, EDITABLE, type Distro, type Look } from "@/lib/customize";
import { getState, hasUnsavedChanges, update, useStore } from "@/lib/store";

/** Clear window: just enough shade for light text to read on a bright wallpaper. */
export const clearShade = (dark: boolean) => (dark ? 0.3 : 0.15);
export const useLook = () => useStore((s) => s.look) ?? DEFAULT_LOOK;
export const setLook = (patch: Partial<Look>) => update((s) => ({ ...s, look: { ...(s.look ?? DEFAULT_LOOK), ...patch }, distroId: undefined }));

/** Applies the current look to the page: theme tokens, light/dark, density, wallpaper. */
export function LookApplier() {
  const look = useLook();
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const root = document.documentElement;
    const css = cssTheme(look.theme, resolvedTheme !== "light");
    if (!css) root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", css);
  }, [look.theme, resolvedTheme]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = look.density;
    root.toggleAttribute("data-star-still", !!look.starStill);
    for (const k of EDITABLE) root.style.removeProperty(`--${k}`);
    for (const [k, v] of Object.entries(look.overrides)) root.style.setProperty(`--${k}`, v);
    if (look.radius !== undefined) root.style.setProperty("--radius", `${look.radius}rem`);
    else root.style.removeProperty("--radius");
    root.dataset.font = look.font ?? "default";
    root.dataset.messages = look.messages ?? "bubbles";
    root.dataset.motion = look.motion ?? "full";
    root.style.setProperty("--chat-width", { normal: "52rem", wide: "68rem", full: "100%" }[look.chatWidth ?? "normal"]);
    // Text size scales everything sized in rem, so the whole app grows or shrinks together.
    if (look.textScale && look.textScale !== 1) root.style.fontSize = `calc(var(--base-font) * ${look.textScale})`;
    else root.style.removeProperty("font-size");
  }, [look]);
  return <Backdrop />;
}

/** Tell the background to reload your picture/video after it changes. */
export const BACKDROP_EVENT = "moonc-backdrop";

/** Your background behind the app (picture, GIF, video and/or an effect); the chat area lets it show through. */
function Backdrop() {
  const look = useLook();
  const b = look.backdrop ?? { blur: 0, hue: 0, saturate: 1, brightness: 1, effect: "none" as const, amount: 1 };
  const [file, setFile] = useState<{ url: string; video: boolean }>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let url = "";
    const load = () =>
      loadBackdrop().then((blob) => {
        if (url) URL.revokeObjectURL(url);
        url = blob ? URL.createObjectURL(blob) : "";
        setFile(blob ? { url, video: blob.type.startsWith("video/") } : undefined);
      });
    load();
    addEventListener(BACKDROP_EVENT, load);
    return () => {
      removeEventListener(BACKDROP_EVENT, load);
      if (url) URL.revokeObjectURL(url);
    };
  }, []);
  const src = file?.url ?? look.wallpaper;
  // In a Clear window the real desktop is the background, so your picture steps aside.
  const clear = !!desktop()?.settings.clearWindow;
  const on = !clear && (!!src || b.effect !== "none");
  useEffect(() => {
    const root = document.documentElement;
    if (on) root.dataset.backdrop = "";
    else delete root.dataset.backdrop;
    if (clear && look.clearShade !== undefined) root.style.setProperty("--clear-shade", `${Math.round(look.clearShade * 100)}%`);
    else root.style.removeProperty("--clear-shade");
    if (on) root.style.setProperty("--wallpaper-tint", `color-mix(in oklch, var(--background) ${Math.round(look.wallpaperTint * 100)}%, transparent)`);
  }, [on, clear, look.wallpaperTint, look.clearShade]);
  useEffect(() => (canvas.current ? runEffect(canvas.current, b.effect, b.amount) : undefined), [b.effect, b.amount]);
  // A video background rests while the window is hidden, and stays still when the system asks for reduced motion.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sync = () => (document.hidden || still ? v.pause() : v.play().catch(() => {}));
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [file]);
  if (!on) return null;
  const filter = `blur(${b.blur}px) hue-rotate(${b.hue}deg) saturate(${b.saturate}) brightness(${b.brightness})`;
  const media = "absolute inset-0 size-full object-cover";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {src && (file?.video ? <video ref={video} src={src} muted loop playsInline className={media} style={{ filter, transform: b.blur ? "scale(1.05)" : undefined }} /> : (
        // eslint-disable-next-line @next/next/no-img-element -- your own picture from this device
        <img src={src} alt="" className={media} style={{ filter, transform: b.blur ? "scale(1.05)" : undefined }} />
      ))}
      <canvas ref={canvas} className="absolute inset-0 size-full" />
    </div>
  );
}

/** `setTheme`: a setup made for the dark (or the light) switches to it, unless you follow the sun. */
export function applyDistro(d: Distro, setTheme: (mode: string) => void) {
  fadeTheme(() => {
    update((s) => ({ ...s, look: d.look, distroId: d.id }));
    if (d.mode && !sunPlace()) setTheme(d.mode);
  });
  // In Settings the save bar already says the change waits for Save, so no extra pop-up there.
  if (!hasUnsavedChanges()) toast.success(`${d.name} applied.`);
}

/** Change theme or light/dark by melting the old look into the new one, as one picture, so nothing lags behind. */
export function fadeTheme(change: () => void) {
  const root = document.documentElement;
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  root.classList.add("theme-switch");
  const melt = document.startViewTransition(async () => {
    flushSync(change);
    // The theme's own colors follow in an effect. Drawing is on hold here, so wait on a timer, not a frame.
    await new Promise((r) => setTimeout(r, 40));
  });
  const done = () => root.classList.remove("theme-switch");
  melt.ready.then(done, done);
  melt.finished.catch(() => {});
}

export const currentLook = () => getState().look ?? DEFAULT_LOOK;
