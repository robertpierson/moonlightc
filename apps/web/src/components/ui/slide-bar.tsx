"use client";

import { useState } from "react";
import { cn } from "cn";

/** A thick bar you slide. With `stops` it glides under your finger and settles on the nearest one. */
export function SlideBar({ label, value, min = 0, max, step = 1, stops, shown, muted, fill, knob, onChange, className }: { label: string; value: number; min?: number; max: number; step?: number; stops?: boolean; shown?: string; muted?: boolean; fill?: React.ReactNode; knob?: React.ReactNode; onChange: (v: number) => void; className?: string }) {
  const [drag, setDrag] = useState<number>();
  const at = ((drag ?? value) - min) / (max - min);
  const count = Math.round((max - min) / step) + 1;
  return (
    <span className={cn("slide-bar relative block h-6", (!stops || drag !== undefined) && "sliding", className)} style={{ "--at": at } as React.CSSProperties} data-muted={muted || undefined}>
      <span aria-hidden className="slide-track">
        <span className="slide-fill">{fill}</span>
        {stops && Array.from({ length: count }, (_, i) => <span key={i} className="slide-stop" style={{ "--stop": i / (count - 1) } as React.CSSProperties} data-on={i / (count - 1) <= at || undefined} />)}
        <span className="slide-knob">{knob}</span>
      </span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={shown}
        min={min}
        max={max}
        step={stops && drag !== undefined ? "any" : step}
        value={drag ?? value}
        onPointerDown={() => stops && setDrag(value)}
        onPointerUp={() => setDrag(undefined)}
        onPointerCancel={() => setDrag(undefined)}
        onBlur={() => setDrag(undefined)}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (drag !== undefined) setDrag(v);
          const next = stops ? min + Math.round((v - min) / step) * step : v;
          if (next !== value || muted) onChange(next);
        }}
        className="absolute inset-0 size-full cursor-pointer touch-pan-y opacity-0"
      />
    </span>
  );
}
