"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { reportError } from "@/lib/analytics";

/** A screen crashed. Say so plainly, say nothing was lost, and give a way back in (instead of Next's blank error page). */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  useEffect(() => {
    reportError(error, "boundary");
  }, [error]);
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-center text-foreground">
      <div className="grid max-w-md justify-items-center gap-4">
        <h1 className="text-xl font-semibold">Something went wrong on this screen.</h1>
        <p className="text-sm text-muted-foreground">Your chats and settings are still saved on this device. Try again, or reload the app.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => (reset ? reset() : location.reload())}>Try again</Button>
          <Button variant="outline" onClick={() => location.assign("/app")}>
            Reload the app
          </Button>
        </div>
        {error.digest && <p className="text-xs text-muted-foreground">Error code: {error.digest}</p>}
      </div>
    </main>
  );
}
