"use client";

import { useLayoutEffect, useRef, useState } from "react";

const key = (name: string) => `moonc:size:${name}`;

/**
 * A drag handle on one edge of its parent panel (the parent must be `relative`). It sets the CSS variable
 * `--size-<name>`, which the panel's own class uses, so dragging never re-renders the app. Sizes are remembered on
 * this device; a double-click goes back to the normal size; the arrow keys work when it has focus.
 */
export function Resizer({ name, label, edge, min, max, className = "" }: { name: string; label: string; edge: "left" | "right" | "top"; min: number; max: number; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const from = useRef<{ at: number; size: number }>(undefined);
  const [size, setSize] = useState<number>();
  const vertical = edge === "top";

  const apply = (px?: number) => {
    const v = px === undefined ? undefined : Math.round(Math.min(max, Math.max(min, px)));
    if (v === undefined) document.documentElement.style.removeProperty(`--size-${name}`);
    else document.documentElement.style.setProperty(`--size-${name}`, `${v}px`);
    return v;
  };
  const keep = (px?: number) => {
    const v = apply(px);
    setSize(v);
    try {
      if (v === undefined) localStorage.removeItem(key(name));
      else localStorage.setItem(key(name), String(v));
    } catch {}
  };
  useLayoutEffect(() => {
    const saved = Number(localStorage.getItem(key(name)));
    if (saved > 0) apply(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per panel
  }, [name]);

  const now = () => {
    const r = el.current!.parentElement!.getBoundingClientRect();
    return vertical ? r.height : r.width;
  };
  const moved = (e: React.PointerEvent) => from.current!.size + ((vertical ? e.clientY : e.clientX) - from.current!.at) * (edge === "right" ? 1 : -1);
  const end = (e: React.PointerEvent) => {
    if (!from.current) return;
    keep(moved(e));
    from.current = undefined;
    document.body.style.removeProperty("cursor");
    document.body.style.removeProperty("user-select");
  };

  return (
    <div
      ref={el}
      role="separator"
      aria-label={label}
      aria-orientation={vertical ? "horizontal" : "vertical"}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={size ?? min}
      tabIndex={0}
      title="Drag to resize. Double-click to reset."
      className={`absolute z-20 touch-none bg-transparent transition-colors outline-none hover:bg-ring/60 focus-visible:bg-ring active:bg-ring ${
        vertical ? "inset-x-0 top-0 h-1.5 cursor-row-resize" : `inset-y-0 hidden w-1.5 cursor-col-resize md:block ${edge === "right" ? "right-0" : "left-0"}`
      } ${className}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { at: vertical ? e.clientY : e.clientX, size: now() };
        document.body.style.cursor = vertical ? "row-resize" : "col-resize";
        document.body.style.userSelect = "none";
      }}
      onPointerMove={(e) => from.current && apply(moved(e))}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => keep(undefined)}
      onKeyDown={(e) => {
        const grow = { right: "ArrowRight", left: "ArrowLeft", top: "ArrowUp" }[edge];
        const shrink = { right: "ArrowLeft", left: "ArrowRight", top: "ArrowDown" }[edge];
        if (e.key === "Home") keep(undefined);
        else if (e.key === grow) keep(now() + 24);
        else if (e.key === shrink) keep(now() - 24);
        else return;
        e.preventDefault();
      }}
    />
  );
}
