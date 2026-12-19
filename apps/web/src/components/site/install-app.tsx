"use client";

import { Download, X } from "lucide-react";
import { useEffect, useState } from "react";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISSED = "moonc:install-dismissed";

function wasDismissed() {
  try {
    return typeof window !== "undefined" && localStorage.getItem(DISMISSED) === "1";
  } catch {
    return false;
  }
}

/**
 * Shows a real install button only where the browser offers one (Chrome, Edge, Android).
 * `compact` is the sidebar version: it can be hidden for good, and says nothing once installed.
 */
export function InstallApp({ className, compact = false }: { className?: string; compact?: boolean }) {
  const [evt, setEvt] = useState<PromptEvent>();
  const [installed, setInstalled] = useState(false);
  // Nothing renders until the browser offers an install, so reading storage here can't mismatch the server.
  const [dismissed, setDismissed] = useState(() => compact && wasDismissed());
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as PromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    addEventListener("beforeinstallprompt", onPrompt);
    addEventListener("appinstalled", onInstalled);
    return () => {
      removeEventListener("beforeinstallprompt", onPrompt);
      removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (installed) return compact ? null : <p className="mt-4 font-medium">Installed. Find MoonlightC with your other apps.</p>;
  if (!evt || dismissed) return null;
  const install = (
    <button
      className={className ?? "btn-primary mt-4 px-6 py-3"}
      onClick={async () => {
        await evt.prompt();
        await evt.userChoice;
        setEvt(undefined);
      }}
    >
      {compact && <Download className="size-4 shrink-0" aria-hidden />}
      Install MoonlightC
    </button>
  );
  if (!compact) return install;
  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1 [&>button]:w-full">{install}</div>
      <button
        type="button"
        aria-label="Hide Install MoonlightC"
        title="Hide. You can still install from your browser's menu."
        className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
        onClick={() => {
          setDismissed(true);
          try {
            localStorage.setItem(DISMISSED, "1");
          } catch {}
        }}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
