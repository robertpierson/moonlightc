"use client";

import { Check, Code2, Copy, Download, Eye, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { FullScreenButton, Stage } from "@/components/code/stage";
import { artifactDocument, downloadArtifact, type Artifact } from "@/lib/artifacts";

export function ArtifactPanel({ artifact, onClose }: { artifact: Artifact; onClose: () => void }) {
  // Keep code edits if the panel is closed and opened again, instead of quietly throwing them away.
  const key = editsKey(artifact.code);
  const [code, setCode] = useState(() => {
    try {
      return localStorage.getItem(key) ?? artifact.code;
    } catch {
      return artifact.code;
    }
  });
  const edit = (next: string) => {
    setCode(next);
    try {
      if (next === artifact.code) localStorage.removeItem(key);
      else localStorage.setItem(key, next);
    } catch {}
  };
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState(false);
  const current = { ...artifact, code };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy. Select the code in the Code tab and copy it from there.");
    }
  };

  return (
    <section
      aria-label="Artifact"
      className="flex h-full min-h-0 flex-col bg-background"
      // Esc closes the panel, like other panels; full screen handles its own Esc first.
      onKeyDown={(e) => {
        if (e.key !== "Escape" || full || e.defaultPrevented) return;
        e.stopPropagation();
        onClose();
      }}
    >
      <header className="flex h-14 shrink-0 items-center gap-1 border-b px-2">
        <h2 className="min-w-0 flex-1 truncate px-2 text-sm font-medium">{artifact.title}</h2>
        <div role="tablist" className="flex rounded-lg bg-muted p-0.5">
          <Button role="tab" aria-selected={tab === "preview"} size="sm" variant={tab === "preview" ? "secondary" : "ghost"} onClick={() => setTab("preview")}>
            <Eye /> Preview
          </Button>
          <Button role="tab" aria-selected={tab === "code"} size="sm" variant={tab === "code" ? "secondary" : "ghost"} onClick={() => setTab("code")}>
            <Code2 /> Code
          </Button>
        </div>
        {tab === "preview" && <FullScreenButton onClick={() => setFull(true)} />}
        <Button variant="ghost" size="icon" aria-label={copied ? "Copied" : "Copy code"} onClick={copy}>
          {copied ? <Check /> : <Copy />}
        </Button>
        {code !== artifact.code && (
          <Button variant="ghost" size="icon" aria-label="Undo my code edits" title="Undo my code edits" onClick={() => edit(artifact.code)}>
            <RotateCcw />
          </Button>
        )}
        <Button variant="ghost" size="icon" aria-label="Download artifact" onClick={() => downloadArtifact(current)}>
          <Download />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Close artifact" onClick={onClose}>
          <X />
        </Button>
      </header>
      {tab === "preview" ? (
        // No allow-same-origin: the artifact runs in an opaque origin and can't touch MoonlightC's storage or keys.
        <Stage full={full} onExit={() => setFull(false)}>
          <iframe title={artifact.title} sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" allow="fullscreen" srcDoc={artifactDocument(current)} className="block h-full w-full border-0 bg-white" />
        </Stage>
      ) : (
        <Textarea aria-label="Artifact code" value={code} onChange={(e) => edit(e.target.value)} spellCheck={false} className="min-h-0 flex-1 resize-none rounded-none border-0 font-mono text-xs" />
      )}
    </section>
  );
}

function editsKey(code: string) {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) | 0;
  return `moonc:artifact-edit:${(h >>> 0).toString(36)}-${code.length.toString(36)}`;
}
