"use client";

import { Maximize, Minimize, Monitor, Smartphone, Tablet } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

const SIZES = [
  { id: "full", label: "Full width", icon: <Monitor />, width: "100%" },
  { id: "tablet", label: "Tablet", icon: <Tablet />, width: "768px" },
  { id: "phone", label: "Phone", icon: <Smartphone />, width: "390px" },
] as const;
export type ScreenSize = (typeof SIZES)[number]["id"];
export const screenWidth = (id: ScreenSize) => SIZES.find((s) => s.id === id)!.width;

/** Full width, tablet or phone: how wide the previewed site is. */
export function ScreenSizes({ value, onChange }: { value: ScreenSize; onChange: (s: ScreenSize) => void }) {
  return (
    <div role="radiogroup" aria-label="Screen size" className="hidden gap-0.5 sm:flex">
      {SIZES.map((s) => (
        <Button key={s.id} type="button" role="radio" aria-checked={value === s.id} aria-label={s.label} title={s.label} size="icon-sm" variant={value === s.id ? "secondary" : "ghost"} onClick={() => onChange(s.id)}>
          {s.icon}
        </Button>
      ))}
    </div>
  );
}

export function FullScreenButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" size="icon-sm" variant="ghost" aria-label="Full screen" title="Full screen (Esc to leave)" onClick={onClick}>
      <Maximize />
    </Button>
  );
}

/**
 * Holds a preview's frame and shows it full screen. Where the browser can't do real full screen (iPhone), it fills the
 * window. Only the class changes, so the running app never restarts.
 */
export function Stage({ full, onExit, children }: { full: boolean; onExit: () => void; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const exit = useRef(onExit);
  useEffect(() => {
    exit.current = onExit;
  }, [onExit]);
  useEffect(() => {
    if (!full) return;
    const change = () => !document.fullscreenElement && exit.current();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.fullscreenElement && exit.current();
    document.addEventListener("fullscreenchange", change);
    addEventListener("keydown", esc);
    el.current?.requestFullscreen?.().catch(() => {});
    return () => {
      document.removeEventListener("fullscreenchange", change);
      removeEventListener("keydown", esc);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [full]);
  return (
    <div ref={el} className={full ? "fixed inset-0 z-50 overflow-auto bg-background" : "relative min-h-0 flex-1 overflow-auto bg-muted/40"}>
      {children}
      {full && (
        <Button size="sm" variant="secondary" className="fixed top-2 right-2 opacity-40 hover:opacity-100 focus-visible:opacity-100" onClick={onExit}>
          <Minimize /> Exit full screen
        </Button>
      )}
    </div>
  );
}
