"use client";

import { Loader2, RotateCw, SquareChevronRight, Trash2, Wrench } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Resizer } from "@/components/ui/resizer";
import type { CodeProject } from "@/lib/code";
import { previewDocument } from "@/lib/preview";
import { FullScreenButton, ScreenSizes, screenWidth, Stage, type ScreenSize } from "./stage";

interface Line {
  id: number;
  level: string;
  text: string;
}
const KEEP = 500;
let nextLine = 1;

/** The project running live: its errors, its console, screen sizes and full screen. */
export function PreviewPane({ project, onFix }: { project: CodeProject; onFix: (error: string) => void }) {
  // Rebuilt shortly after the files change; runs in a sandbox with no access to MoonlightC.
  const [doc, setDoc] = useState("");
  const [reload, setReload] = useState(0);
  const [failed, setFailed] = useState<string>();
  const [lines, setLines] = useState<Line[]>([]);
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<ScreenSize>("full");
  const [full, setFull] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  // Which build last finished loading, so a blank white frame doesn't look like a broken app while it starts.
  const [loaded, setLoaded] = useState("0:");
  const building = `${reload}:${doc}`;
  const { files, template } = project;
  useEffect(() => {
    const t = setTimeout(() => {
      setFailed(undefined);
      setLines([]);
      setDoc(previewDocument({ files, template }, location.origin));
    }, 400);
    return () => clearTimeout(t);
  }, [files, template]);
  // The app's errors and console lines arrive as messages from its frame; anything else is ignored.
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const d = e.data as { mooncPreviewError?: unknown; mooncPreviewLog?: unknown } | null;
      const m = d?.mooncPreviewError;
      if (typeof m === "string" && m.trim()) setFailed(m.trim().slice(0, 600));
      if (Array.isArray(d?.mooncPreviewLog)) {
        const more = d.mooncPreviewLog.slice(0, KEEP).map((l: { level?: unknown; text?: unknown }) => ({ id: nextLine++, level: String(l?.level), text: String(l?.text).slice(0, 5000) }));
        setLines((old) => [...old, ...more].slice(-KEEP));
      }
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, []);
  const errors = lines.filter((l) => l.level === "error").length;
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b p-1">
        <ScreenSizes value={size} onChange={setSize} />
        <span className="flex-1" />
        <Button size="xs" variant={open ? "secondary" : "ghost"} aria-pressed={open} onClick={() => setOpen((v) => !v)}>
          <SquareChevronRight /> Console{errors ? <span className="text-destructive">({errors})</span> : lines.length ? ` (${lines.length})` : ""}
        </Button>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => {
            setFailed(undefined);
            setLines([]);
            setReload((n) => n + 1);
          }}
        >
          <RotateCw /> Reload
        </Button>
        <FullScreenButton onClick={() => setFull(true)} />
      </div>
      {failed && (
        <div role="alert" className="flex shrink-0 items-start gap-3 border-b bg-destructive/10 px-3 py-2 text-sm">
          <p className="min-w-0 flex-1">
            <span className="font-medium">The app hit an error: </span>
            <span className="break-words text-muted-foreground">{failed.split("\n")[0]}</span>
          </p>
          <Button size="xs" onClick={() => onFix(failed)}>
            <Wrench /> Fix it
          </Button>
        </div>
      )}
      <Stage full={full} onExit={() => setFull(false)}>
        <iframe
          ref={frame}
          key={reload}
          title="Preview"
          sandbox="allow-scripts allow-forms allow-modals allow-popups allow-pointer-lock"
          allow="fullscreen"
          srcDoc={doc}
          className="mx-auto block h-full max-w-full border-0 bg-white"
          style={{ width: screenWidth(size) }}
          onLoad={() => setLoaded(building)}
        />
        {loaded !== building && !failed && (
          // Fades in only if starting takes a moment, so quick rebuilds after an edit don't flash.
          <div
            role="status"
            className="absolute inset-0 grid place-items-center bg-background/80 text-sm text-muted-foreground [--tw-enter-opacity:0] [animation:enter_.2s_ease-out_.6s_both]"
          >
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" /> Starting your app…
            </span>
          </div>
        )}
      </Stage>
      {open && <Console lines={lines} onClear={() => setLines([])} onRun={(code) => frame.current?.contentWindow?.postMessage({ mooncPreviewRun: code }, "*")} />}
    </div>
  );
}

const TONE: Record<string, string> = { error: "text-destructive", warn: "text-amber-700 dark:text-amber-300", input: "text-muted-foreground", result: "text-link" };

function Console({ lines, onClear, onRun }: { lines: Line[]; onClear: () => void; onRun: (code: string) => void }) {
  const [code, setCode] = useState("");
  const past = useRef<string[]>([]);
  const at = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lines]);
  return (
    <section aria-label="Console" className="relative flex h-[min(var(--size-console,11rem),70%)] shrink-0 flex-col border-t font-mono text-xs">
      <Resizer name="console" label="Resize the console" edge="top" min={96} max={900} />
      <div ref={list} role="log" aria-label="Console output" tabIndex={0} className="min-h-0 flex-1 overflow-auto px-3 pt-2">
        {lines.length === 0 && <p className="text-muted-foreground">Everything the app logs shows here. You can run JavaScript in the app below.</p>}
        {lines.map((l) => (
          <p key={l.id} className={`break-words whitespace-pre-wrap ${TONE[l.level] ?? ""}`}>
            {l.level === "input" ? "> " : ""}
            {l.text}
          </p>
        ))}
      </div>
      <form
        className="flex items-center gap-1 p-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!code.trim()) return;
          past.current.push(code);
          at.current = past.current.length;
          onRun(code);
          setCode("");
        }}
      >
        <Input
          aria-label="Run JavaScript in the app"
          placeholder="Run JavaScript in the app"
          spellCheck={false}
          autoComplete="off"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            at.current = Math.max(0, Math.min(past.current.length, at.current + (e.key === "ArrowUp" ? -1 : 1)));
            setCode(past.current[at.current] ?? "");
          }}
          className="h-7 flex-1 font-mono text-xs"
        />
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Clear console" title="Clear console" onClick={onClear}>
          <Trash2 />
        </Button>
      </form>
    </section>
  );
}
