"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Shown while a section's code downloads. Stays blank for a moment so fast
 * loads don't flash, then says it's loading so a slow one doesn't look broken.
 */
export function PanelLoading() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 300);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
      {show && (
        <>
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> Loading…
        </>
      )}
    </div>
  );
}
