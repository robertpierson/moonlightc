"use client";

import { Check, FilePlus, Pencil, Trash2, Undo2, X } from "lucide-react";
import dynamic from "next/dynamic";
import { PanelLoading } from "@/components/panel-loading";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Resizer } from "@/components/ui/resizer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { applyChange, normalizePath, revertChange, searchFiles, type CodeProject } from "@/lib/code";

const Editor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), { ssr: false, loading: () => <PanelLoading /> });
const DiffEditor = dynamic(() => import("@monaco-editor/react").then((m) => m.DiffEditor), { ssr: false, loading: () => <PanelLoading /> });

const LANGUAGES: Record<string, string> = { js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript", ts: "typescript", tsx: "typescript", css: "css", scss: "scss", html: "html", svg: "xml", xml: "xml", json: "json", md: "markdown", py: "python", sql: "sql", yml: "yaml", yaml: "yaml", sh: "shell" };
const language = (p: string) => LANGUAGES[p.split(".").pop() ?? ""] ?? "plaintext";
const theme = () => (document.documentElement.classList.contains("dark") ? "vs-dark" : "light");

// Set by the Ctrl+P shortcut, which can arrive before this panel is on screen.
let searchAsked = false;
export function askForFileSearch() {
  searchAsked = true;
  dispatchEvent(new Event("moonc:code-search"));
}

/** The project's files: the editor (with search, new, rename, delete) or the changes made to them. */
export function CodePanel({ project, mode, onChange }: { project: CodeProject; mode: "code" | "changes"; onChange: (p: CodeProject) => void }) {
  const [file, setFile] = useState<string>();
  const [line, setLine] = useState<number>();
  const [query, setQuery] = useState("");
  const [naming, setNaming] = useState<"new" | "rename">();
  const [at, setAt] = useState<number>();
  const search = useRef<HTMLInputElement>(null);
  // Ctrl+P or Ctrl+Shift+F (from anywhere in Code) lands in the search box.
  useEffect(() => {
    const on = () => {
      searchAsked = false;
      search.current?.focus();
    };
    // Opening the tab also lands there, except on a phone or tablet, where it would pop up the keyboard over the code
    // (unless the shortcut is what opened it).
    if (searchAsked || !matchMedia("(pointer: coarse) and (hover: none)").matches) on();
    addEventListener("moonc:code-search", on);
    return () => removeEventListener("moonc:code-search", on);
  }, []);

  const change = project.history.find((c) => c.at === at) ?? project.history[0];
  const latest = change === project.history[0];
  const paths = mode === "changes" ? Object.keys(change?.after ?? {}).sort() : Object.keys(project.files).sort();
  const current = file && paths.includes(file) ? file : paths[0];
  const hits = mode === "code" ? searchFiles(project.files, query) : [];

  const open = (path: string, at?: number) => {
    setFile(path);
    setLine(at);
  };
  const save = (raw: string) => {
    try {
      const path = normalizePath(raw);
      if (path in project.files) throw new Error(`${path.slice(1)} already exists.`);
      onChange(
        naming === "rename" && current
          ? applyChange(project, `Renamed ${current.slice(1)} to ${path.slice(1)}`, [{ path, content: project.files[current] }], [current])
          : applyChange(project, `Added ${path.slice(1)}`, [{ path, content: "" }]),
      );
      open(path);
      setNaming(undefined);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
      <div className="relative flex max-h-48 min-h-0 shrink-0 flex-col border-b lg:max-h-none lg:w-[min(var(--size-files,13rem),60%)] lg:border-r lg:border-b-0">
        {mode === "code" && (
          <div className="flex gap-1 border-b p-1">
            <Input ref={search} type="search" aria-label="Search files" placeholder="Search files" title="Ctrl+P" value={query} onChange={(e) => setQuery(e.target.value)} className="h-7 min-w-0 flex-1 text-xs" />
            <Button size="icon-sm" variant="ghost" aria-label="New file" title="New file" onClick={() => setNaming("new")}>
              <FilePlus />
            </Button>
          </div>
        )}
        {mode === "code" && query.trim() ? (
          <ul aria-label="Search results" className="min-h-0 flex-1 overflow-y-auto p-1 text-xs">
            {hits.map((h) => (
              <li key={`${h.path}:${h.line ?? 0}`}>
                <button className="grid w-full rounded px-2 py-1 text-left hover:bg-accent" onClick={() => open(h.path, h.line)}>
                  <span className="truncate">
                    {h.path.slice(1)}
                    {h.line ? `:${h.line}` : ""}
                  </span>
                  {h.text && <span className="truncate font-mono text-muted-foreground">{h.text}</span>}
                </button>
              </li>
            ))}
            {!hits.length && <li className="p-2 text-muted-foreground">Nothing found.</li>}
          </ul>
        ) : (
          <ul aria-label="Files" className="min-h-0 flex-1 overflow-y-auto p-1 text-sm">
            {paths.map((p) => (
              <li key={p}>
                <button aria-current={p === current ? "true" : undefined} title={p.slice(1)} className="w-full truncate rounded px-2 py-1 text-left hover:bg-accent aria-[current=true]:bg-accent" onClick={() => open(p)}>
                  {p.slice(1)}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Resizer name="files" label="Resize the file list" edge="right" min={140} max={700} className="md:hidden lg:block" />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {mode === "code" && (
          <div className="flex min-h-9 items-center gap-1 border-b px-2 text-sm">
            {naming ? (
              <form
                className="flex flex-1 items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  save(String(new FormData(e.currentTarget).get("path")));
                }}
                onKeyDown={(e) => e.key === "Escape" && setNaming(undefined)}
              >
                <Input key={naming} name="path" autoFocus required aria-label={naming === "new" ? "New file name" : "New name"} placeholder="src/Button.js" defaultValue={naming === "rename" ? current?.slice(1) : ""} className="h-7 flex-1 font-mono text-xs" />
                <Button type="submit" size="icon-sm" variant="ghost" aria-label="Save name">
                  <Check />
                </Button>
                <Button type="button" size="icon-sm" variant="ghost" aria-label="Cancel" onClick={() => setNaming(undefined)}>
                  <X />
                </Button>
              </form>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{current?.slice(1)}</span>
                {current && (
                  <>
                    <Button size="icon-sm" variant="ghost" aria-label="Rename this file" title="Rename this file" onClick={() => setNaming("rename")}>
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Delete this file"
                      title="Delete this file"
                      onClick={() => {
                        const next = applyChange(project, `Deleted ${current.slice(1)}`, [], [current]);
                        onChange(next);
                        toast(`Deleted ${current.slice(1)}. You can undo it in Changes.`);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        )}
        {mode === "code" &&
          (current ? (
            <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
              <Editor
                path={current}
                language={language(current)}
                value={project.files[current]}
                line={line}
                theme={theme()}
                options={{ minimap: { enabled: false }, fontSize: 13, wordWrap: "on", automaticLayout: true, bracketPairColorization: { enabled: true }, stickyScroll: { enabled: true } }}
                onChange={(v) => v !== undefined && v !== project.files[current] && onChange({ ...project, files: { ...project.files, [current]: v }, updatedAt: Date.now() })}
              />
            </div>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">No files yet. Add one with the button next to the search box.</p>
          ))}
        {mode === "changes" &&
          (change ? (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b p-2 text-sm">
                {project.history.length > 1 ? (
                  <Select value={String(change.at)} onValueChange={(v) => setAt(Number(v))}>
                    <SelectTrigger size="sm" aria-label="Which change" className="min-w-0 flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {project.history.map((c, i) => (
                        <SelectItem key={`${c.at}:${i}`} value={String(c.at)}>
                          {c.summary}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="flex-1">{change.summary}</span>
                )}
                <span className="text-xs text-muted-foreground">{new Date(change.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                {latest && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setAt(undefined);
                      onChange(revertChange(project, change));
                    }}
                  >
                    <Undo2 /> Undo this change
                  </Button>
                )}
              </div>
              <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
                <DiffEditor
                  original={(current && change.before[current]) ?? ""}
                  modified={(current && (latest ? project.files[current] : change.after[current])) ?? ""}
                  language={current ? language(current) : "plaintext"}
                  theme={theme()}
                  options={{ readOnly: true, renderSideBySide: false, minimap: { enabled: false }, automaticLayout: true }}
                />
              </div>
            </>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">No AI changes yet.</p>
          ))}
      </div>
    </div>
  );
}
