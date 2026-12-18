"use client";

import { useEffect, useState } from "react";

/** Three little moons rolling through their phases while the model gets going. Same for every model. */
export function MoonLoader({ label = "Thinking" }: { label?: string }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const t = setInterval(() => setSecs(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div role="status" aria-label="Waiting for the model" className="flex items-center gap-3 text-sm text-muted-foreground">
      <span className="moon-loader" aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <span className="moon-loader-text">
        {label}
        {secs >= 4 && <span className="tabular-nums"> · {secs}s</span>}
      </span>
    </div>
  );
}
