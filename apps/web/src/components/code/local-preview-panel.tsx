"use client";

import { ExternalLink, Loader2, Monitor, RotateCw, Smartphone, Tablet, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { localUrl, reachable } from "@/lib/local-preview";

const SIZES = [
  { id: "full", label: "Full width", icon: <Monitor />, width: "100%" },
  { id: "tablet", label: "Tablet", icon: <Tablet />, width: "768px" },
  { id: "phone", label: "Phone", icon: <Smartphone />, width: "390px" },
] as const;

/** A site running on this computer, shown inside MoonlightC (like a browser tab next to the chat). */
export function LocalPreviewPanel({ url, onChange, onClose }: { url: string; onChange: (url: string) => void; onClose: () => void }) {
  const [typed, setTyped] = useState(url);
  const [reload, setReload] = useState(0);
  const [size, setSize] = useState<(typeof SIZES)[number]["id"]>("full");
  const [up, setUp] = useState<boolean>();
  const [bad, setBad] = useState(false);

  // Wait for the dev server to start (Claude Code often prints the address a moment before it answers).
  useEffect(() => {
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const check = async () => {
      const ok = await reachable(url);
      if (stop) return;
      setUp(ok);
      if (!ok) t = setTimeout(check, 1500);
    };
    void Promise.resolve().then(() => {
      if (stop) return;
      setUp(undefined);
      return check();
    });
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [url, reload]);

  const host = new URL(url).host;
  return (
    <section aria-label="Preview" className="flex h-full min-h-0 flex-col bg-background">
      <form
        className="flex items-center gap-1 border-b p-2"
        onSubmit={(e) => {
          e.preventDefault();
          const u = localUrl(typed);
          setBad(!u);
          if (u) {
            setTyped(u);
            if (u === url) setReload((n) => n + 1);
            else onChange(u);
          }
        }}
      >
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Reload" onClick={() => setReload((n) => n + 1)}>
          <RotateCw />
        </Button>
        <Input aria-label="Address" aria-invalid={bad} value={typed} onChange={(e) => (setTyped(e.target.value), setBad(false))} className="h-8 min-w-0 flex-1 font-mono text-xs" />
        <div role="radiogroup" aria-label="Screen size" className="hidden gap-0.5 sm:flex">
          {SIZES.map((s) => (
            <Button key={s.id} type="button" role="radio" aria-checked={size === s.id} aria-label={s.label} size="icon-sm" variant={size === s.id ? "secondary" : "ghost"} onClick={() => setSize(s.id)}>
              {s.icon}
            </Button>
          ))}
        </div>
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Open in your browser" title="Open in your browser" onClick={() => window.open(url, "_blank", "noopener")}>
          <ExternalLink />
        </Button>
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Close preview" onClick={onClose}>
          <X />
        </Button>
      </form>
      {bad && (
        <p role="alert" className="border-b px-3 py-1.5 text-xs text-destructive">
          Only sites on this computer can show here, like localhost:5173.
        </p>
      )}
      <div className="relative min-h-0 flex-1 overflow-auto bg-muted/40">
        {up === false || up === undefined ? (
          <div role="status" className="grid h-full place-content-center justify-items-center gap-2 p-6 text-center text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
            <p>Waiting for {host} to start…</p>
            <p className="max-w-xs text-xs">It shows here as soon as it answers. If nothing is running there, ask the AI to start it, or start it in Code &gt; Terminal.</p>
          </div>
        ) : (
          <iframe
            key={`${url}#${reload}`}
            title={`Preview of ${host}`}
            src={url}
            // The site keeps its own storage and scripts, but can't reach MoonlightC (different address).
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
            className="mx-auto block h-full border-0 bg-white"
            style={{ width: SIZES.find((s) => s.id === size)!.width }}
          />
        )}
      </div>
    </section>
  );
}
