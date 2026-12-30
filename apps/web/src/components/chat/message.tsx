"use client";

import { TASKS } from "@/lib/auto-model";
import { getState } from "@/lib/store";
import type { UIMessage } from "ai";
import { AppWindow, Brain, ListChecks, Check, Columns2, MousePointerClick, Copy, FileText, GitBranch, Link2, Loader2, Globe, Plug, Puzzle, Search, Terminal, Pencil, RotateCcw, Share2, Volume2, VolumeX, PencilLine } from "lucide-react";
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useGallery } from "@/lib/gallery";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { utterance } from "@/lib/voice";
import { Textarea } from "@/components/ui/textarea";
import { extractArtifacts, type Artifact } from "@/lib/artifacts";
import { groupSteps } from "@/lib/steps";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// The markdown renderer (code highlighting, math, diagrams) is large, so it loads only once there is an answer to show.
const Markdown = dynamic(() => import("./markdown"), { ssr: false, loading: () => <div className="h-5" /> });

export interface Usage {
  inputTokens?: number;
  outputTokens?: number;
}

/** What the message box can ask a message to do (ArrowUp on an empty box edits the last message you sent). */
export interface MessageHandle {
  edit: () => void;
}

// The edit box opens with the cursor after the last word, ready to keep typing.
const cursorAtEnd = (el: HTMLTextAreaElement | null) => el?.setSelectionRange(el.value.length, el.value.length);

export const textOf = (m: UIMessage) =>
  m.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("\n\n");

function Action({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** One tap to reshape the last answer, so nobody has to think up the follow-up wording. */
export const REWORKS = [
  { label: "Shorter", prompt: "Make that answer shorter. Keep only what matters most." },
  { label: "Simpler words", prompt: "Explain that again in simpler words, as if to someone new to the topic." },
  { label: "More detail", prompt: "Go deeper on that answer, with more detail and an example." },
  { label: "As a checklist", prompt: "Turn that answer into a short checklist of steps I can follow." },
  { label: "As a table", prompt: "Put that answer into a table." },
] as const;

const FILE_BLOCK = /<file name="([^"]*)">\n[\s\S]*?\n<\/file>\n\n/g;

/** Split a user message into inlined text files and what the user actually typed. */
function splitFiles(text: string) {
  const names = [...text.matchAll(FILE_BLOCK)].map((m) => m[1]);
  const blocks = (text.match(FILE_BLOCK) ?? []).join("");
  return { names, blocks, typed: text.replace(FILE_BLOCK, "") };
}

interface ToolPart {
  type: "tool-web_search" | "tool-fetch_url";
  state: string;
  input?: { query?: string; url?: string };
  output?: { results?: { title: string; url: string }[]; title?: string; url?: string };
  errorText?: string;
}

type ImagePart = { state: string; input?: { prompt?: string }; output?: { imageId?: string; error?: string } };
/** A picture the AI made in this chat (kept in your Studio gallery on this device). */
function ChatImage({ part }: { part: ImagePart }) {
  const item = useGallery().find((g) => g.id === part.output?.imageId);
  const url = useMemo(() => (item ? URL.createObjectURL(item.blob) : undefined), [item]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  if (part.output?.error) return <p className="mb-2 text-sm text-destructive">Couldn&apos;t make the picture: {part.output.error}</p>;
  if (!part.output) return <div className="mb-2 grid aspect-square w-full max-w-sm animate-pulse place-items-center rounded-xl border bg-muted text-sm text-muted-foreground">Painting…</div>;
  if (!url) return <p className="mb-2 text-sm text-muted-foreground">This picture is in the Studio gallery on the device that made it.</p>;
  return (
    <a href={url} download={`moonlightc-${part.output.imageId}.png`} className="mb-2 block w-full max-w-md" title="Download">
      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob URL */}
      <img src={url} alt={part.input?.prompt ?? "Picture"} className="w-full rounded-xl border" />
    </a>
  );
}

function ToolCall({ part }: { part: ToolPart }) {
  const search = part.type === "tool-web_search";
  const label = search ? `Searched the web: ${part.input?.query ?? "…"}` : `Read ${part.output?.title ?? part.input?.url ?? "a page"}`;
  if (part.state === "output-error") {
    return <p className="mb-2 text-sm text-destructive">{search ? "Web search" : "Reading the page"} failed: {part.errorText}</p>;
  }
  const done = part.state === "output-available";
  return (
    <details className="mb-2 text-sm text-muted-foreground">
      <summary className="cursor-pointer select-none">
        {done ? (search ? <Search className="mr-1 inline size-3.5" /> : <Link2 className="mr-1 inline size-3.5" />) : <Loader2 className="mr-1 inline size-3.5 animate-spin" />}
        {label}
      </summary>
      <ul className="mt-1 grid gap-1 border-l-2 pl-3">
        {(search ? (part.output?.results ?? []) : part.output?.url ? [{ title: part.output.title ?? part.output.url, url: part.output.url }] : []).map((r, i) => (
          <li key={i} className="truncate">
            <a href={r.url} target="_blank" rel="noreferrer" className="text-link underline underline-offset-4">
              {r.title || r.url}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

function describeComputer(i?: Record<string, unknown>) {
  if (!i) return "Using the computer…";
  if (i.action === "type") return `Typed ${String(i.text ?? "").length} characters`;
  if (i.action === "key") return `Pressed ${String(i.keys)}`;
  if (i.action === "screenshot") return "Looked at the screen";
  if (typeof i.x === "number") return `${String(i.action).replace("_", " ")} at ${Math.round(i.x)}, ${Math.round(Number(i.y))}`;
  return String(i.action);
}

interface ConnectorPart {
  toolName: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  approval?: { id: string; approved?: boolean; isAutomatic?: boolean };
}

function ConnectorCall({ part, onApproval }: { part: ConnectorPart; onApproval?: (id: string, approved: boolean) => void }) {
  const [server, tool] = part.toolName.includes("__") ? part.toolName.replace(/^mod_/, "").split("__") : ["", part.toolName];
  const label = `${tool.replace(/_/g, " ")}${server ? ` (${server.replace(/_/g, " ")})` : ""}`;
  if (part.state === "approval-requested" && !part.approval?.isAutomatic) {
    return (
      <div role="group" aria-label={`Approve ${label}`} className="mb-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
        <p className="font-medium">Allow the AI to use {label}?</p>
        <pre className="mt-1 max-h-40 overflow-auto font-mono text-xs whitespace-pre-wrap text-muted-foreground">{JSON.stringify(part.input, null, 2)}</pre>
        <div className="mt-2 flex gap-2">
          <Button size="sm" onClick={() => onApproval?.(part.approval!.id, true)}>
            Allow once
          </Button>
          <Button size="sm" variant="outline" onClick={() => onApproval?.(part.approval!.id, false)}>
            Deny
          </Button>
        </div>
      </div>
    );
  }
  const denied = part.state === "output-denied" || part.approval?.approved === false;
  const done = part.state === "output-available" || part.state === "output-error" || denied;
  return (
    <details className="mb-2 text-sm text-muted-foreground">
      <summary className="cursor-pointer select-none">
        {done ? <Plug className="mr-1 inline size-3.5" /> : <Loader2 className="mr-1 inline size-3.5 animate-spin" />}
        {denied ? `Denied: ${label}` : part.state === "output-error" ? `${label} failed` : `Used ${label}`}
      </summary>
      <pre className="mt-1 max-h-60 overflow-auto rounded-md bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
        {part.errorText ?? JSON.stringify(part.output ?? part.input, null, 2)?.slice(0, 4000)}
      </pre>
    </details>
  );
}

interface PyPart {
  state: string;
  input?: { code?: string };
  output?: { output?: string; error?: string };
  errorText?: string;
}

function PythonCall({ part }: { part: PyPart }) {
  const done = part.state === "output-available" || part.state === "output-error";
  const failed = part.state === "output-error" || !!part.output?.error;
  return (
    <details className="mb-2 text-sm text-muted-foreground">
      <summary className="cursor-pointer select-none">
        {done ? <Terminal className="mr-1 inline size-3.5" /> : <Loader2 className="mr-1 inline size-3.5 animate-spin" />}
        {done ? (failed ? "Ran Python (error)" : "Ran Python") : "Running Python in your browser…"}
      </summary>
      <pre className="mt-1 overflow-x-auto rounded-md bg-muted p-2 font-mono text-xs">{part.input?.code}</pre>
      {done && (
        <pre className="mt-1 overflow-x-auto rounded-md border p-2 font-mono text-xs whitespace-pre-wrap">
          {part.output?.output}
          {part.output?.error ?? part.errorText}
        </pre>
      )}
    </details>
  );
}

function describeBrowser(action: string, input: Record<string, unknown> = {}) {
  const what = String(input.text ?? input.ref ?? "");
  if (action === "tabs") return "Checked your shared tabs";
  if (action === "read") return "Read a shared tab";
  if (action === "scroll") return "Scrolled a shared tab";
  if (action === "click") return `Clicked ${what ? `"${what}"` : "in a shared tab"}`;
  if (action === "type") return `Typed into ${what ? `"${what}"` : "a field"}`;
  if (action === "open") return `Opened ${String(input.url ?? "a page")}`;
  return "Used a shared tab";
}

export function Message({
  ref,
  message,
  streaming,
  fresh,
  isLast,
  costLabel,
  onEdit,
  onRegenerate,
  onBranch,
  onCompare,
  onRework,
  onOpenArtifact,
  onApproval,
  onShare,
}: {
  ref?: React.Ref<MessageHandle>;
  message: UIMessage;
  streaming: boolean;
  /** Arrived while you were looking, so it moves into place. */
  fresh?: boolean;
  isLast: boolean;
  costLabel?: string;
  onEdit?: (text: string) => void;
  onRegenerate?: () => void;
  onBranch?: () => void;
  /** Ask other models this same question side by side. */
  onCompare?: () => void;
  /** Ask for the last answer again in another shape (shorter, simpler, a checklist...). */
  onRework?: (prompt: string) => void;
  onOpenArtifact?: (a: Artifact) => void;
  onApproval?: (id: string, approved: boolean) => void;
  /** Put this question and answer at a link anyone can open. */
  onShare?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const text = textOf(message);
  const isUser = message.role === "user";
  const { names, blocks, typed } = isUser ? splitFiles(text) : { names: [], blocks: "", typed: text };
  const fileParts = message.parts.filter((p) => p.type === "file");

  // Leaving the edit box (Esc, Cancel, Send) gives focus back to where it was (e.g. the message box), so you can keep typing.
  const focusBefore = useRef<HTMLElement | null>(null);
  const startEdit = () => {
    focusBefore.current = document.activeElement as HTMLElement | null;
    setDraft(typed);
    setEditing(true);
  };
  const stopEdit = () => {
    setEditing(false);
    focusBefore.current?.focus();
  };
  // Same rules as the pencil button; an edit already in progress is left alone.
  useImperativeHandle(ref, () => ({
    edit: () => {
      if (!editing && onEdit && text) startEdit();
    },
  }));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // The browser can refuse (no permission, or the page isn't focused): say so instead of doing nothing.
      return toast.error("Couldn't copy. Select the text and copy it instead.");
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const speak = () => {
    if (speaking) {
      speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const u = utterance(text);
    u.onend = u.onerror = () => setSpeaking(false);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setSpeaking(true);
  };

  if (editing) {
    return (
      <div className="ml-auto grid w-full max-w-[85%] gap-2">
        <Textarea
          ref={cursorAtEnd}
          aria-label="Edit message"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            // Enter sends the edit, like the message box; Shift+Enter is a new line. On phones Enter stays a new line.
            if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse) and (hover: none)").matches) {
              e.preventDefault();
              if (draft.trim()) {
                stopEdit();
                onEdit?.(blocks + draft.trim());
              }
              return;
            }
            if (e.key !== "Escape") return;
            // This Esc is used up here, so it doesn't also stop a reply that's being written.
            e.preventDefault();
            stopEdit();
          }}
          className="min-h-24"
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={stopEdit}>
            Cancel
          </Button>
          <Button
            disabled={!draft.trim()}
            onClick={() => {
              stopEdit();
              onEdit?.(blocks + draft.trim());
            }}
          >
            Send
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={`group flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`} data-role={message.role}>
      <div className={isUser ? `msg-user ${fresh ? "glass-rise " : ""}max-w-[85%] rounded-2xl bg-secondary px-4 py-2.5 whitespace-pre-wrap` : `w-full min-w-0${fresh ? " glass-settle" : ""}`}>
        {isUser ? (
          <>
            {(fileParts.length > 0 || names.length > 0) && (
              <div className="mb-2 flex flex-wrap gap-2">
                {fileParts.map((f, i) =>
                  f.mediaType.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={f.url} alt={f.filename ?? "Attached image"} className="max-h-48 rounded-lg" />
                  ) : (
                    <span key={i} className="inline-flex items-center gap-1 rounded-md bg-background/60 px-2 py-1 text-xs">
                      <FileText className="size-3.5" /> {f.filename ?? "PDF"}
                    </span>
                  ),
                )}
                {names.map((n, i) => (
                  <span key={`t${i}`} className="inline-flex items-center gap-1 rounded-md bg-background/60 px-2 py-1 text-xs">
                    <FileText className="size-3.5" /> {n}
                  </span>
                ))}
              </div>
            )}
            {typed}
          </>
        ) : (
          <>
            {groupSteps(message.parts).map((g, gi, all) => {
              const renderPart = (p: (typeof message.parts)[number], i: number) =>
              p.type === "reasoning" && p.text ? (
                <details key={i} className="mb-2 text-sm text-muted-foreground">
                  <summary className="cursor-pointer select-none">Thinking</summary>
                  <div className="mt-1 border-l-2 pl-3 whitespace-pre-wrap">{p.text}</div>
                </details>
              ) : p.type === "tool-make_image" ? (
                <ChatImage key={i} part={p as unknown as ImagePart} />
              ) : p.type === "tool-run_python" ? (
                <PythonCall key={i} part={p as unknown as PyPart} />
              ) : p.type === "tool-web_search" || p.type === "tool-fetch_url" ? (
                <ToolCall key={i} part={p as unknown as ToolPart} />
              ) : p.type === "tool-computer" ? (
                <p key={i} className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <MousePointerClick className="size-3.5" /> {describeComputer((p as unknown as { input?: Record<string, unknown> }).input)}
                </p>
              ) : p.type.startsWith("tool-browser_") ? (
                <p key={i} className="mb-2 flex items-center gap-1 text-sm text-muted-foreground">
                  <Globe className="size-3.5" /> {describeBrowser(p.type.slice(13), (p as unknown as { input?: Record<string, unknown> }).input)}
                </p>
              ) : p.type === "tool-load_skill" ? (
                <p key={i} className="mb-2 flex items-center gap-1 text-sm text-muted-foreground">
                  <Puzzle className="size-3.5" /> Using skill {String((p as unknown as { input?: { name?: string } }).input?.name ?? "")}
                </p>
              ) : p.type === "tool-save_memory" ? (
                <p key={i} className="mb-2 flex items-center gap-1 text-sm text-muted-foreground">
                  <Brain className="size-3.5" /> Remembered: {String((p as unknown as { input?: { fact?: string } }).input?.fact ?? "")}
                </p>
              ) : /^tool-(gmail|calendar|drive|youtube|spotify|slack|discord|x)_/.test(p.type) ? (
                <ConnectorCall key={i} part={{ ...(p as unknown as ConnectorPart), toolName: `${/^tool-(spotify|slack|discord|x)_/.exec(p.type)?.[1] ?? "google"}__${p.type.slice(5)}` }} onApproval={onApproval} />
              ) : p.type.startsWith("tool-files_") ? (
                <ConnectorCall key={i} part={{ ...(p as unknown as ConnectorPart), toolName: `your_files__${p.type.slice(11)}` }} onApproval={onApproval} />
              ) : p.type.startsWith("tool-mod_") ? (
                <ConnectorCall key={i} part={{ ...(p as unknown as ConnectorPart), toolName: p.type.slice(5) }} onApproval={onApproval} />
              ) : p.type === "dynamic-tool" ? (
                <ConnectorCall key={i} part={p as unknown as ConnectorPart} onApproval={onApproval} />
              ) : p.type === "text" ? (
                <Markdown key={i} text={p.text} streaming={streaming} />
              ) : null;
              if (!g.steps) return renderPart(g.items[0][0], g.items[0][1]);
              const live = streaming && gi === all.length - 1;
              return (
                <div key={`steps-${g.items[0][1]}`} role="group" aria-label="Steps" className="mb-3 rounded-xl border bg-card/60 p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    {live ? <Loader2 className="size-3.5 animate-spin" /> : <ListChecks className="size-3.5" />}
                    {live ? `Working, step ${g.items.length}` : `${g.items.length} steps`}
                  </p>
                  <ol className="grid gap-0.5 border-l-2 border-border pl-3 [&>li>*]:mb-0.5">
                    {g.items.map(([p, i]) => (
                      <li key={i} className="min-w-0">
                        {renderPart(p, i)}
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </>
        )}
      </div>
      {!isUser &&
        (message.metadata as { connectorErrors?: string[] } | undefined)?.connectorErrors?.map((e) => (
          <p key={e} className="text-xs text-amber-700 dark:text-amber-300">
            Connector unavailable: {e}
          </p>
        ))}
      {!streaming && !isUser && onOpenArtifact && (
        <div className="flex flex-wrap gap-2">
          {extractArtifacts(text).map((a, i) => (
            <Button key={i} variant="outline" size="sm" onClick={() => onOpenArtifact(a)}>
              <AppWindow /> Open {a.title}
            </Button>
          ))}
        </div>
      )}
      {!streaming && text && (
        <div className="flex items-center gap-0.5 opacity-100 transition-opacity mouse:opacity-0 mouse:group-hover:opacity-100 mouse:group-focus-within:opacity-100">
          <Action label={copied ? "Copied" : "Copy"} onClick={copy}>
            {copied ? <Check /> : <Copy />}
          </Action>
          {isUser ? (
            <>
              {onEdit && (
                <Action label="Edit and resend" onClick={startEdit}>
                  <Pencil />
                </Action>
              )}
              {onCompare && (
                <Action label="Compare answers from other models" onClick={onCompare}>
                  <Columns2 />
                </Action>
              )}
            </>
          ) : (
            <>
              <Action label={speaking ? "Stop reading" : "Read aloud"} onClick={speak}>
                {speaking ? <VolumeX /> : <Volume2 />}
              </Action>
              {onShare && (
                <Action label="Share this answer" onClick={onShare}>
                  <Share2 />
                </Action>
              )}
              {isLast && onRegenerate && (
                <Action label="Regenerate" onClick={onRegenerate}>
                  <RotateCcw />
                </Action>
              )}
              {isLast && onRework && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Rework this answer" title="Rework this answer">
                      <PencilLine />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Rework this answer</DropdownMenuLabel>
                    {REWORKS.map((r) => (
                      <DropdownMenuItem key={r.label} onSelect={() => onRework(r.prompt)}>
                        {r.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </>
          )}
          {onBranch && (
            <Action label="Branch into a new chat from here" onClick={onBranch}>
              <GitBranch />
            </Action>
          )}
          {costLabel && <span className="px-1 text-xs text-muted-foreground">{costLabel}</span>}
          {!isUser && typeof (message.metadata as { autoTask?: unknown } | undefined)?.autoTask === "string" && (
            <span className="px-1 text-xs text-muted-foreground">{autoLabel(message.metadata as { autoTask: string; modelId?: string })}</span>
          )}
          {!isUser && typeof (message.metadata as { answeredBy?: unknown } | undefined)?.answeredBy === "string" && (
            <span className="px-1 text-xs text-muted-foreground">Free: {(message.metadata as { answeredBy: string }).answeredBy}</span>
          )}
        </div>
      )}
    </div>
  );
}

/** "Auto: Coding, Claude Sonnet 4.5": which kind of task Auto saw and the model it chose for it. */
function autoLabel(m: { autoTask: string; modelId?: string }) {
  const task = TASKS.find((t) => t.id === m.autoTask)?.name ?? m.autoTask;
  const name = getState().connections.flatMap((c) => c.models).find((x) => x.id === m.modelId)?.name ?? m.modelId;
  return `Auto: ${task}${name ? `, ${name}` : ""}`;
}
