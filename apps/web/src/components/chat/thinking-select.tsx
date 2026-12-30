"use client";

import { EFFORTS, readEffort } from "@moonc/core";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SlideBar } from "@/components/ui/slide-bar";
import { update, useStore } from "@/lib/store";

const TOP = EFFORTS.length - 1;
const LIGHTS = ["#a8ecd0", "#a9cdfb", "#cdb8fb", "#f9b9d8"];

/** The sky inside the bar: still at first, then stars, faster and more of them with every level. Ultra gets the northern lights. */
function Sky({ level }: { level: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext("2d");
    if (!g) return;
    const scale = Math.min(2, devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = w * scale;
    c.height = h * scale;
    g.scale(scale, scale);
    const stars = Array.from({ length: [0, 5, 9, 14, 20, 22][level] }, (_, i) => ({ x: (i * 97.3) % w, y: 3 + ((i * 53.7) % (h - 6)), r: 0.5 + ((i * 31) % 10) / 12, v: 0.6 + ((i * 17) % 10) / 12, p: i }));
    const speed = [0, 5, 10, 20, 46, 90][level];
    const draw = (t: number) => {
      g.clearRect(0, 0, w, h);
      if (level === TOP) {
        g.globalAlpha = 0.85;
        LIGHTS.forEach((color, i) => {
          g.strokeStyle = color;
          g.lineWidth = h * 0.62;
          g.beginPath();
          for (let x = -20; x <= w + 20; x += 10) g.lineTo(x, h * (0.5 + 0.55 * Math.sin(x / 46 + t * (0.9 + i * 0.23) + i * 1.7)));
          g.stroke();
        });
      }
      g.fillStyle = "#fff";
      for (const s of stars) {
        const x = (s.x + t * speed * s.v) % (w + 20);
        g.globalAlpha = 0.45 + 0.5 * Math.sin(t * 2.2 * s.v + s.p);
        if (g.globalAlpha > 0.95) g.globalAlpha = 0.95;
        // The faster it flies, the longer its tail.
        g.beginPath();
        g.roundRect(x - 10, s.y, s.r * 2 + (level > 3 ? speed * 0.09 * s.v : 0), s.r * 2, s.r);
        g.fill();
      }
      g.globalAlpha = 1;
    };
    draw(3);
    if (!speed || matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off") return;
    let id = requestAnimationFrame(function tick(ms) {
      draw(ms / 1000);
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [level]);
  return <canvas ref={ref} aria-hidden className="absolute inset-y-0 left-0 h-full w-(--bar)" />;
}

/** A level's name. Ultra's letters ripple in the colors of the northern lights. */
function Word({ level, name }: { level: number; name: string }) {
  if (level !== TOP) return name;
  return (
    <>
      <span className="sr-only">{name}</span>
      <span aria-hidden className="ultra-word">
        {[...name].map((l, i) => (
          <i key={i} style={{ "--i": i } as React.CSSProperties}>
            {l}
          </i>
        ))}
      </span>
    </>
  );
}

/** How hard the AI thinks: the same six levels for every model (packages/core/src/thinking.ts turns them into each one's own setting). */
export function ThinkingSelect() {
  const chosen = readEffort(useStore((s) => s.thinking));
  const at = EFFORTS.findIndex((e) => e.id === chosen);
  const now = EFFORTS[at];
  const set = (i?: number) => update((s) => ({ ...s, thinking: i === undefined ? undefined : EFFORTS[i].id }));
  // The message box glows and its words flow while Ultra is on (globals.css).
  useEffect(() => {
    document.documentElement.toggleAttribute("data-ultra", at === TOP);
    return () => document.documentElement.removeAttribute("data-ultra");
  }, [at]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button data-tour="effort" variant="ghost" size="sm" className="h-8 gap-1.5 px-2 font-normal" aria-label={`Effort: ${now?.name ?? "Auto"}`}>
          <span aria-hidden className="effort-gauge" data-level={at}>
            <span style={{ width: now ? `${((at + 1) / EFFORTS.length) * 100}%` : 0 }} />
          </span>
          {now ? <Word level={at} name={now.name} /> : "Effort"}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="effort-pop w-64 gap-2.5 rounded-2xl p-3.5" data-level={at}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-base leading-none" style={{ fontWeight: 450 + Math.max(0, at) * 50 }}>
            {now ? <Word level={at} name={now.name} /> : "Auto"}
          </p>
          {now && (
            <button type="button" onClick={() => set()} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Back to auto
            </button>
          )}
        </div>
        <SlideBar label="Effort" stops max={TOP} value={now ? at : 2} muted={!now} shown={now?.name ?? "Auto"} onChange={set} fill={now && <Sky key={at} level={at} />} knob={at === TOP && <Logo className="ultra-star size-3.5" />} />
        <p className="text-xs text-muted-foreground">{now?.hint ?? "The model decides how long to think."}</p>
      </PopoverContent>
    </Popover>
  );
}
