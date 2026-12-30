"use client";

import { useEffect, useRef, useState } from "react";
import { BASE } from "./app-link";
import { DEMO_CHAPTERS } from "./pages";

/** The real app on film. Plays while it's on screen and pauses when it isn't. The buttons jump to a part. Under reduced motion it waits for Play. */
export function DemoVideo({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(0);
  const [paused, setPaused] = useState(true);
  const [stopped, setStopped] = useState(false); // the person pressed Pause, so scrolling back doesn't start it again

  useEffect(() => {
    const v = ref.current;
    if (!v || stopped || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.3 });
    io.observe(v);
    return () => io.disconnect();
  }, [stopped]);

  const play = () => {
    setStopped(false);
    ref.current?.play().catch(() => {});
  };
  const active = DEMO_CHAPTERS.findLastIndex((c) => now >= c.t - 0.05);
  return (
    <div className={className}>
      <div className="frame relative mx-auto w-full max-w-5xl">
        <video
          ref={ref}
          src={`${BASE}/demo/stjarna-demo.mp4`}
          poster={`${BASE}/demo/poster.jpg`}
          muted
          loop
          playsInline
          preload="metadata"
          width={1280}
          height={800}
          aria-label="Stjarna in use: asking for a trip plan, choosing how hard the AI thinks, planning a week in the calendar, and building a tip calculator"
          className="block aspect-[16/10] h-auto w-full"
          onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
        />
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-1 gap-y-1 text-[15px]">
        <button
          onClick={() => {
            if (paused) return play();
            setStopped(true);
            ref.current?.pause();
          }}
          aria-label={paused ? "Play the film" : "Pause the film"}
          className="grid size-10 place-items-center rounded-full hover:bg-[var(--band)]"
        >
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
            <path d={paused ? "M4 2.5l9 5.5-9 5.5z" : "M4 3h3v10H4zM9 3h3v10H9z"} fill="currentColor" />
          </svg>
        </button>
        {DEMO_CHAPTERS.map((c, i) => (
          <button
            key={c.label}
            onClick={() => {
              ref.current!.currentTime = c.t;
              play();
            }}
            aria-pressed={i === active}
            className={`rounded-full px-3.5 py-2 transition-colors ${i === active ? "bg-[var(--band)] font-medium" : "text-[var(--mist)] hover:text-[var(--ink)]"}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="mt-1 text-sm text-[var(--faint)]">Filmed in the real app, with sample answers.</p>
    </div>
  );
}
