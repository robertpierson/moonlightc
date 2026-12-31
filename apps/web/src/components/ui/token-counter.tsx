"use client";

import { useLayoutEffect, useRef } from "react";
import { useTokensUsed } from "@/lib/live-tokens";
import { cn } from "@/lib/utils";

const LINE = 1.2;

/** Every token used on this device, as wheels of digits that roll up while an AI writes. */
export function TokenCounter({ className, digit }: { className?: string; digit?: string }) {
  const used = useTokensUsed();
  const box = useRef<HTMLSpanElement>(null);
  const shown = useRef<number>(undefined);
  const chars = [...used.toLocaleString("en-US")];

  useLayoutEffect(() => {
    const wheels = [...box.current!.querySelectorAll<HTMLElement>(".digit-wheel")].reverse();
    const draw = (v: number) => {
      shown.current = v;
      let below = 0;
      wheels.forEach((w, i) => {
        const n = v / 10 ** i;
        // The last wheel turns all the time. The others turn along while the one to their right goes from 9 to 0.
        const at = (Math.floor(n) % 10) + (i ? Math.max(0, below - 9) : n % 1);
        below = at;
        w.style.transform = `translateY(${-at * LINE}em)`;
      });
    };
    draw(shown.current ?? used);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return draw(used);
    let last = performance.now();
    let raf = 0;
    const roll = (now: number) => {
      const gap = used - shown.current!;
      const near = Math.abs(gap) < 0.02;
      draw(near ? used : shown.current! + gap * (1 - Math.exp(-(now - last) / 350)));
      last = now;
      if (!near) raf = requestAnimationFrame(roll);
    };
    if (shown.current !== used) raf = requestAnimationFrame(roll);
    return () => cancelAnimationFrame(raf);
  }, [used]);

  return (
    <span className={cn("inline-flex tabular-nums", className)} style={{ lineHeight: LINE }}>
      <span className="sr-only" data-testid="tokens-used">
        {chars.join("")}
      </span>
      <span ref={box} aria-hidden className="inline-flex">
        {chars.map((c, i) => (
          // Counted from the right, so a new digit in front doesn't restart the others.
          <span key={chars.length - i} className={c === "," ? undefined : cn("overflow-hidden", digit)}>
            {c === "," ? c : <span className="digit-wheel" />}
          </span>
        ))}
      </span>
    </span>
  );
}

/** The counter at the foot of the sidebar, once there is something to count. */
export function TokensUsed({ onClick }: { onClick: () => void }) {
  if (!useTokensUsed()) return null;
  return (
    <button title="Every token your AIs used on this device" onClick={onClick} className="mx-2 -mb-1 flex items-baseline gap-1.5 rounded-md px-1.5 py-1 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
      <TokenCounter className="text-sm font-medium text-foreground" /> tokens used
    </button>
  );
}
