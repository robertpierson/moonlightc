"use client";

import { useChat } from "@ai-sdk/react";
import { NewProject } from "./new-project";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, lastAssistantMessageIsCompleteWithToolCalls } from "ai";
import { followEnd, readerScrolled } from "@/lib/follow";
import { loadSkill, skillsInstructions } from "@/lib/claude-plugins";
import { activePlugins, activeServers, mcpPayload } from "@/lib/project-tools";
import { askForFileSearch, CodePanel } from "./code-panel";
import { PermissionMode } from "./permission-mode";
import { PreviewPane } from "./preview-pane";
import { ArrowUp, Columns2, Download, ExternalLink, FileCode2, FolderDown, Loader2, MessageSquare, MoreHorizontal, PanelLeft, PanelRightClose, PanelRightOpen, Plug, Plus, Square, Trash2, Upload, X } from "lucide-react";
import dynamic from "next/dynamic";
import { PanelLoading } from "@/components/panel-loading";
import { useEffect, useRef, useState } from "react";
import { Kept, useKeepGoing } from "@/lib/keep-going";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Resizer } from "@/components/ui/resizer";
import { Textarea } from "@/components/ui/textarea";
import { ModelPicker } from "@/components/chat/model-picker";
import { ThinkingSelect } from "@/components/chat/thinking-select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { composeText, isSupported, MAX_TOTAL_BYTES, readAttachment, type Attachment } from "@/lib/attachments";
import { Message } from "@/components/chat/message";
import { ProjectToolsDialog } from "@/components/library/project-tools";
import { applyChange, codeInstructions, pushToGitHub, zipProject, type CodeProject } from "@/lib/code";
import { routeLocal } from "@/lib/local-transport";
import { deleteProjectWithUndo, getProject, saveProject, useCodeProjects } from "@/lib/code-store";
import { desktop } from "@/lib/desktop";
import { findModel, getState, useStore, type ModelRef } from "@/lib/store";
import { isAuto, resolveAuto } from "@/lib/auto-model";
import { FREE, freeId, freePool, isFree } from "@/lib/free-models";
import { FreeKeyStart } from "@/components/chat/free-key-start";

// The terminal only exists in the PC app, so its code loads only when it's opened there.
const ProjectTerminal = dynamic(() => import("./project-terminal").then((m) => m.ProjectTerminal), { ssr: false, loading: () => <PanelLoading /> });

/** No model yet: open Models and keys instead of a dead-end error. What they typed stays in the box. */
function needModel() {
  toast("Connect a model to send this. Your message is kept.");
  dispatchEvent(new Event("moonc:open-keys"));
}

const STARTERS = ["A tip calculator with a dark theme", "A to-do list that remembers my tasks", "A planets quiz that keeps score"];

/** After the assistant changes the app, a few common next asks, so nobody stalls on what to type next. */
const NEXT_STEPS = [
  { label: "Make it look nicer", prompt: "Make the app look more polished: better spacing, colors and type. Keep everything working." },
  { label: "Make it work on phones", prompt: "Make the app work well on a phone screen: big enough buttons, nothing cut off." },
  { label: "Add a feature", prompt: "Add one small feature that fits this app well. Say in one sentence what you added." },
  { label: "Check for bugs", prompt: "Look over the app for bugs or anything confusing, fix what you find, and list the fixes briefly." },
] as const;

/** Free and Auto stand for real models: Free starts with the first free model, Auto uses the Coding pick. */
function resolveModel(r?: ModelRef) {
  const s = getState();
  if (isFree(r)) return findModel(freePool(s.connections, s.freePicks)[0]);
  if (isAuto(r)) return findModel(resolveAuto("coding", s.autoPicks));
  return findModel(r);
}

function AiPanel({ keptId, project, chatId, onChange, onChat, onOpen }: { keptId: string; project: CodeProject; chatId?: string; onChange: (p: CodeProject) => void; onChat: (id: string) => void; onOpen: () => void }) {
  // Each project holds several chats; this panel shows one (or a new one, saved after its first message).
  const [id] = useState(() => chatId ?? crypto.randomUUID());
  // Once it's saved, not being in the project any more means you deleted it: nothing is changed or saved for it again.
  const wasSaved = useRef(!!chatId);
  const deleted = () => wasSaved.current && !getProject(project.id)?.chats?.some((c) => c.id === id);
  const [initial] = useState(() => project.chats?.find((c) => c.id === id)?.messages ?? []);
  const lastModel = useStore((s) => s.lastModel);
  const [model, setModel] = useState<ModelRef | undefined>(lastModel);
  const fresh = project.history.length === 0 && !project.folder && !project.repo;
  // Nothing connected yet: the free Google key steps sit right here instead of a dead end at send.
  const noKeys = useStore((s) => s.connections.length === 0);
  // Unsent text stays when you switch away and come back (per project chat, on this device), like Chat.
  const draftKey = `moonc:code-draft:${project.id}:${chatId ?? "new"}`;
  const [input, setInput] = useState(() => (typeof localStorage === "undefined" ? "" : (localStorage.getItem(draftKey) ?? "")));
  useEffect(() => {
    try {
      if (input) localStorage.setItem(draftKey, input);
      else localStorage.removeItem(draftKey);
    } catch {}
  }, [input, draftKey]);
  const projectRef = useRef(project);
  useEffect(() => {
    projectRef.current = project;
  }, [project]);
  const modelRef = useRef(model);
  useEffect(() => {
    modelRef.current = model;
  }, [model]);

  const body = () => {
    const found = resolveModel(modelRef.current);
    if (!found) return {};
    const { apiKey, providerId, baseURL } = found.conn;
    // Free: the server tries the free models in turn and uses the first that answers, as in Chat.
    const s = getState();
    const pool = isFree(modelRef.current)
      ? freePool(s.connections, s.freePicks).flatMap((r) => {
          const f = findModel(r);
          return f ? [{ connection: { apiKey: f.conn.apiKey, providerId: f.conn.providerId, baseURL: f.conn.baseURL }, modelId: f.model.id, id: freeId(r) }] : [];
        })
      : undefined;
    const p = projectRef.current;
    const perm = getState().codePermission ?? "auto";
    const skills = skillsInstructions(activePlugins(p.pluginIds));
    return {
      connection: { apiKey, providerId, baseURL },
      modelId: found.model.id,
      ...(pool ? { pool } : {}),
      thinking: getState().thinking,
      instructions: [codeInstructions(p), skills].filter(Boolean).join("\n\n"),
      code: perm === "plan" ? "plan" : true,
      skills: !!skills || undefined,
      mcp: mcpPayload(activeServers(p.connectorIds), perm === "bypass"),
      // Claude Code (on this PC) works in the project's own folder; never sent to the server.
      ...(providerId === "claude-code" ? { projectId: p.id } : {}),
    };
  };
  // "Ask first": each change waits here until the person applies or rejects it.
  const [pending, setPending] = useState<{ summary: string; paths: string[]; decide: (ok: boolean) => void }>();
  // eslint-disable-next-line react-hooks/refs -- read when a request is sent, not during render
  const [transport] = useState(() => routeLocal(new DefaultChatTransport({ api: "/api/chat", body }), body));
  const { messages, sendMessage, regenerate, clearError, status, stop, error, addToolOutput, addToolApprovalResponse } = useChat({
    id: `code-${id}`,
    messages: initial,
    transport,
    sendAutomaticallyWhen: (o) => lastAssistantMessageIsCompleteWithToolCalls(o) || lastAssistantMessageIsCompleteWithApprovalResponses(o),
    onToolCall: async ({ toolCall }): Promise<void> => {
      if (toolCall.dynamic) return;
      if (toolCall.toolName === "load_skill") {
        const { name, file } = toolCall.input as { name?: string; file?: string };
        addToolOutput({ tool: "load_skill", toolCallId: toolCall.toolCallId, output: loadSkill(activePlugins(projectRef.current.pluginIds), String(name ?? ""), typeof file === "string" && file ? file : undefined) } as never);
        return;
      }
      if (toolCall.toolName !== "write_files" && toolCall.toolName !== "delete_files") return;
      if (deleted()) return;
      try {
        const i = toolCall.input as { summary?: string; files?: { path: string; content: string }[]; paths?: string[] };
        if ((getState().codePermission ?? "auto") === "ask") {
          const paths = toolCall.toolName === "write_files" ? (i.files ?? []).map((f) => f.path) : (i.paths ?? []).map((p) => `${p} (delete)`);
          const ok = await new Promise<boolean>((decide) => setPending({ summary: i.summary ?? (toolCall.toolName === "write_files" ? "Edit files" : "Delete files"), paths, decide }));
          setPending(undefined);
          if (!ok) {
            addToolOutput({ tool: toolCall.toolName, toolCallId: toolCall.toolCallId, output: { ok: false, error: "The person rejected this change. Ask what they'd like instead." } } as never);
            return;
          }
        }
        const cur = getProject(projectRef.current.id) ?? projectRef.current;
        const next = toolCall.toolName === "write_files" ? applyChange(cur, i.summary ?? "Edited files", i.files ?? []) : applyChange(cur, "Deleted files", [], i.paths ?? []);
        projectRef.current = next;
        onChange(next);
        addToolOutput({ tool: toolCall.toolName, toolCallId: toolCall.toolCallId, output: { ok: true, files: Object.keys(next.history[0].after) } } as never);
      } catch (e) {
        addToolOutput({ tool: toolCall.toolName, toolCallId: toolCall.toolCallId, output: { ok: false, error: e instanceof Error ? e.message : String(e) } } as never);
      }
    },
  });
  const busy = status === "streaming" || status === "submitted";
  // It keeps building while you're in another project or section.
  const elsewhere = useKeepGoing({
    id: keptId,
    busy,
    title: project.name,
    error: error && plainError(error.message),
    asks: pending ? "change files" : messages.at(-1)?.parts.some((p) => "state" in p && p.state === "approval-requested") ? "use a tool" : undefined,
    onOpen,
    stop,
  });
  // A failed reply: pick another model and it answers the same request, as in Chat.
  const retryOnSwitch = useRef(false);
  useEffect(() => {
    if (!retryOnSwitch.current || !error) return;
    retryOnSwitch.current = false;
    clearError();
    void regenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, right after the model changed
  }, [model]);
  // Screenshots and files to send with the next message (pasted, dropped or picked), as in Chat.
  const [attached, setAttached] = useState<Attachment[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const attach = async (files: FileList | File[]) => {
    const list = Array.from(files);
    const bad = list.filter((f) => !isSupported(f));
    if (bad.length) toast.error(`Can't attach ${bad.map((f) => f.name).join(", ")}. Images, PDFs and text or code files work.`);
    const read = await Promise.all(list.filter(isSupported).map(readAttachment));
    setAttached((prev) => {
      const next = [...prev, ...read];
      if (next.reduce((n, a) => n + a.size, 0) <= MAX_TOTAL_BYTES) return next;
      toast.error("Attachments are limited to 3 MB per message for now. Remove a file or use a smaller one.");
      return prev;
    });
  };
  // Save the chat into its project whenever a reply finishes.
  useEffect(() => {
    if (busy || !messages.length || deleted()) return;
    const cur = getProject(projectRef.current.id) ?? projectRef.current;
    const first = messages.find((m) => m.role === "user");
    const text = first?.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim() ?? "";
    const old = cur.chats?.find((c) => c.id === id);
    // A first message that failed isn't saved yet: saving opens the chat under its new id, which
    // would wipe the error and its Retry button. It's saved once a try works.
    if (!old && status === "error") return;
    if (old && old.messages.length === messages.length && old.messages.at(-1)?.id === messages.at(-1)?.id) return;
    const chat = { id, title: old?.title || text.slice(0, 60) || "New chat", messages, updatedAt: Date.now() };
    const next = { ...cur, chats: [chat, ...(cur.chats ?? []).filter((c) => c.id !== id)] };
    projectRef.current = next;
    saveProject(next);
    wasSaved.current = true;
    // Opening it here would take you away from the project you're in now.
    if (!old && !elsewhere) onChat(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save when a turn settles
  }, [busy, messages]);
  const bottom = useRef<HTMLDivElement>(null);
  // Follow new text only while the reader is at the bottom; scrolling up to read stays put. Sending always follows.
  const pinned = useRef(true);
  const was = useRef(0);
  useEffect(() => {
    if (messages.at(-1)?.role === "user") {
      pinned.current = true;
      was.current = 0;
    }
    return followEnd(bottom.current, pinned, was);
  }, [messages]);
  useEffect(() => {
    if (elsewhere) return;
    pinned.current = true;
    was.current = 0;
    return followEnd(bottom.current, pinned, was);
  }, [elsewhere]);
  // "Fix it" on the preview: the error goes to the assistant, which explains it plainly and fixes it.
  const busyRef = useRef(busy);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  useEffect(() => {
    if (elsewhere) return;
    const on = (e: Event) => {
      if (busyRef.current) return void toast("The assistant is still working. Try Fix it again when it's done.");
      if (!resolveModel(modelRef.current)) return void needModel();
      sendMessage({ text: `The preview shows this error:

${(e as CustomEvent<string>).detail}

Find the cause, explain it in one plain sentence, then fix it.` });
    };
    addEventListener("moonc:code-fix", on);
    return () => removeEventListener("moonc:code-fix", on);
  }, [sendMessage, elsewhere]);

  return (
    <section aria-label="Code assistant" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b px-1 py-1">
        <ModelPicker compact id="code-model" value={model} onChange={setModel} />
        <ThinkingSelect />
        <span className="flex-1" />
        <PermissionMode />
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto p-3"
        onScroll={(e) => {
          readerScrolled(e.currentTarget, pinned, was);
        }}
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 text-sm">
          {messages.length === 0 && !fresh && <p className="text-muted-foreground">Describe the app or change you want. For example: &quot;a tip calculator with a dark theme&quot;.</p>}
          {messages.length === 0 && fresh && (
            // A blank project: a few starting points, so the first app is one tap and a send away.
            <div className="grid gap-2">
              <p className="text-muted-foreground">Describe the app you want, or start from one of these:</p>
              <div role="group" aria-label="App ideas" className="flex flex-wrap gap-2">
                {STARTERS.map((t) => (
                  <Button key={t} type="button" size="sm" variant="outline" className="h-auto whitespace-normal py-1.5 text-left" onClick={() => setInput(t)}>
                    {t}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {messages.length === 0 && noKeys && (
            <FreeKeyStart onOpenKeys={() => dispatchEvent(new Event("moonc:open-keys"))} onConnected={() => setModel(FREE)} connectedNote="Google connected. Describe your app and send." />
          )}
          {messages.map((m, i) =>
            m.role === "user" ? (
              <Message key={m.id} message={m} streaming={false} isLast={false} />
            ) : (
              <div key={m.id} data-role="assistant" className="grid grid-cols-[minmax(0,1fr)] gap-1">
                {m.parts.map((p, j) =>
                  p.type === "tool-write_files" || p.type === "tool-delete_files" ? (
                    <p key={j} className="flex items-center gap-1 text-xs text-muted-foreground">
                      <FileCode2 className="size-3.5" />
                      {(p as unknown as { input?: { summary?: string } }).input?.summary ?? "Changed files"}
                    </p>
                  ) : null,
                )}
                <Message
                  message={{ ...m, parts: m.parts.filter((p) => p.type !== "tool-write_files" && p.type !== "tool-delete_files") }}
                  streaming={busy && i === messages.length - 1}
                  isLast={false}
                  onApproval={(id, approved) => addToolApprovalResponse({ id, approved })}
                />
              </div>
            ),
          )}
          {!busy && !error && !pending && messages.at(-1)?.role === "assistant" && messages.at(-1)?.parts.some((p) => p.type === "tool-write_files") && (
            <div role="group" aria-label="Next steps" className="flex flex-wrap gap-2">
              {NEXT_STEPS.map((n) => (
                <Button
                  key={n.label}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (!resolveModel(model)) return needModel();
                    sendMessage({ text: n.prompt });
                  }}
                >
                  {n.label}
                </Button>
              ))}
            </div>
          )}
          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2">
              <span className="min-w-0 flex-1 break-words">{plainError(error.message)}</span>
              {!/credit|rejected your key/.test(error.message) && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    retryOnSwitch.current = true;
                    document.getElementById("code-model")?.click();
                  }}
                >
                  Choose another model
                </Button>
              )}
              {/* Try the same request again, so nothing has to be typed twice. */}
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  clearError();
                  void regenerate();
                }}
              >
                Retry
              </Button>
            </div>
          )}
          <div ref={bottom} />
        </div>
      </div>
      {pending && (
        <div role="group" aria-label="Apply this change?" className="grid gap-2 border-t bg-amber-500/10 p-3 text-sm">
          <p className="font-medium">Apply this change? {pending.summary}</p>
          <ul className="max-h-24 overflow-y-auto font-mono text-xs text-muted-foreground">
            {pending.paths.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => pending.decide(true)}>
              Apply
            </Button>
            <Button size="sm" variant="outline" onClick={() => pending.decide(false)}>
              Reject
            </Button>
          </div>
        </div>
      )}
      <form
        className="flex flex-col gap-2 border-t p-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim() || busy) return;
          if (!resolveModel(model)) return needModel();
          sendMessage({ text: composeText(input.trim(), attached), files: attached.flatMap((a) => (a.kind === "file" ? [a.part] : [])) });
          setInput("");
          setAttached([]);
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          void attach(e.dataTransfer.files);
        }}
      >
        {attached.length > 0 && (
          <ul aria-label="Attachments" className="flex flex-wrap gap-1.5">
            {attached.map((a, i) => {
              const name = a.kind === "file" ? (a.part.filename ?? "Picture") : a.name;
              return (
                <li key={i} className="flex items-center gap-1 rounded-md border py-0.5 pr-0.5 pl-2 text-xs">
                  <span className="max-w-40 truncate">{name}</span>
                  <Button type="button" size="icon-xs" variant="ghost" aria-label={`Remove ${name}`} onClick={() => setAttached((x) => x.filter((_, j) => j !== i))}>
                    <X />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void attach(e.target.files);
              e.target.value = "";
            }}
          />
          <Button type="button" size="icon-lg" variant="ghost" aria-label="Attach a screenshot or file" title="Attach a screenshot or file (you can also paste or drop one)" onClick={() => picker.current?.click()}>
            <Plus />
          </Button>
          <Textarea
            onPaste={(e) => {
              if (!e.clipboardData.files.length) return;
              e.preventDefault();
              void attach(e.clipboardData.files);
            }}
            aria-label="Describe a change"
            rows={2}
            className="max-h-48 min-h-12 resize-none"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // On a phone or tablet the return key adds a line, as in most phone apps; the arrow button sends.
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || (!e.ctrlKey && !e.metaKey && matchMedia("(pointer: coarse) and (hover: none)").matches)) return;
              // Enter sends; without this it also adds a new line, which stays when the send can't happen yet.
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }}
            placeholder="What should the app do?"
          />
          {busy ? (
            <Button type="button" size="icon-lg" aria-label="Stop" onClick={() => stop()}>
              <Square className="fill-current" />
            </Button>
          ) : (
            <Button type="submit" size="icon-lg" aria-label="Send to code assistant" disabled={!input.trim()}>
              <ArrowUp />
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}

export function CodeWorkspace({
  projectId,
  chatId,
  onSelect,
  onConnectGitHub,
  onOpenConnectors,
  sidebarHidden,
  onToggleSidebar,
}: {
  projectId?: string;
  chatId?: string;
  onSelect: (id: string, chatId?: string) => void;
  onConnectGitHub: () => void;
  onOpenConnectors: () => void;
  sidebarHidden: boolean;
  onToggleSidebar: () => void;
}) {
  const projects = useCodeProjects();
  const project = projects.find((p) => p.id === projectId) ?? projects[0];
  const [tools, setTools] = useState(false);
  // Phones start on the assistant; wider screens show it beside the preview.
  const [tab, setTab] = useState<"assistant" | "code" | "changes" | "preview" | "terminal">(() => (matchMedia("(min-width: 768px)").matches ? "preview" : "assistant"));
  // Wider screens: the assistant always shows; the preview/code panel beside it can be hidden.
  const [side, setSide] = useState(true);
  // ...and so can the assistant, to give the whole width to the code or the preview.
  const [chat, setChat] = useState(true);
  // The preview next to the code.
  const [split, setSplit] = useState(false);
  const view = tab === "assistant" ? "preview" : tab;
  const hasTerminal = !!desktop()?.code;
  // Opened once, the terminal keeps running behind the other tabs (a dev server shouldn't stop).
  const [terminalFor, setTerminalFor] = useState<string>();
  const sidebarRef = useRef(onToggleSidebar);
  useEffect(() => {
    sidebarRef.current = onToggleSidebar;
  }, [onToggleSidebar]);
  // Shortcuts developers expect: Ctrl+P / Ctrl+Shift+F search, Ctrl+B sidebar. Caught before the editor or the browser.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.target as Element | null)?.closest?.("[data-testid=terminal]")) return;
      const k = e.key.toLowerCase();
      if ((k === "p" && !e.shiftKey) || (k === "f" && e.shiftKey)) {
        setTab("code");
        setSide(true);
        askForFileSearch();
      } else if (k === "b" && !e.shiftKey) sidebarRef.current();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener("keydown", on, true);
    return () => removeEventListener("keydown", on, true);
  }, []);
  const [creating, setCreating] = useState(false);
  const [pushing, setPushing] = useState(false);
  const githubToken = useStore((s) => s.mcpServers?.find((m) => m.preset === "github")?.token);

  if (!project) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <h2 className="text-xl font-semibold">Build an app by describing it</h2>
        <p className="max-w-md text-sm text-muted-foreground">The AI writes the code, you see it run right here, and you can download it or put it on GitHub.</p>
        <Button onClick={() => setCreating(true)}>
          <Plus /> New code project
        </Button>
        <NewProject open={creating} onOpenChange={setCreating} onCreate={(p) => onSelect(p.id)} />
      </div>
    );
  }

  const update = (p: CodeProject) => saveProject(p);
  const openChat = chatId ?? [...(project.chats ?? [])].sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id;
  const aiId = `code:${project.id}:${openChat ?? "new"}`;
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([zipProject(project) as BlobPart], { type: "application/zip" }));
    a.download = `${project.name.replace(/[^\w\- ]+/g, "").trim() || "project"}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b p-2">
        <h2 className="truncate font-mono text-sm font-semibold">
          {project.folder && <span className="text-muted-foreground">{project.folder} / </span>}
          {project.name}
        </h2>
        <Button size="sm" variant="ghost" onClick={() => setTools(true)}>
          <Plug /> Connectors & skills{(project.connectorIds?.length ?? 0) + (project.pluginIds?.length ?? 0) ? ` (${(project.connectorIds?.length ?? 0) + (project.pluginIds?.length ?? 0)})` : ""}
        </Button>
        <span className="flex-1" />
        {githubToken ? (
          <Button
            size="sm"
            variant="outline"
            disabled={pushing}
            onClick={async () => {
              setPushing(true);
              try {
                const repo = await pushToGitHub(project, githubToken);
                update({ ...project, repo });
                toast.success(`Pushed to github.com/${repo}`);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : String(e));
              } finally {
                setPushing(false);
              }
            }}
          >
            {pushing ? <Loader2 className="animate-spin" /> : <Upload />} {project.repo ? "Push changes" : "Put on GitHub"}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={onConnectGitHub}>
            <Upload /> Connect GitHub to publish
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="More project actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={download}>
              <Download /> Download .zip
            </DropdownMenuItem>
            {desktop() && (
              <DropdownMenuItem
                onSelect={async () => {
                  const where = await desktop()!.files.saveProject(project.name, project.files);
                  if (where) toast.success(`Saved to ${where}`);
                }}
              >
                <FolderDown /> Save to folder
              </DropdownMenuItem>
            )}
            {project.repo && (
              <DropdownMenuItem asChild>
                <a href={`https://vercel.com/new/clone?repository-url=${encodeURIComponent(`https://github.com/${project.repo}`)}`} target="_blank" rel="noreferrer">
                  <ExternalLink /> Deploy on Vercel
                </a>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" onSelect={() => deleteProjectWithUndo(project.id)}>
              <Trash2 /> Delete {project.name}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* One panel at a time on narrow screens; assistant beside the preview on wider ones. */}
      <div className="flex flex-wrap items-center gap-1 border-b p-1">
        <Button size="icon-sm" variant="ghost" className="hidden md:inline-flex" aria-label={sidebarHidden ? "Show sidebar" : "Hide sidebar"} title={`${sidebarHidden ? "Show" : "Hide"} sidebar (Ctrl+B)`} onClick={onToggleSidebar}>
          <PanelLeft />
        </Button>
        <div role="tablist" aria-label="Workspace" className="flex flex-wrap items-center gap-1">
          {(["assistant", "preview", "code", "changes", ...(hasTerminal ? (["terminal"] as const) : [])] as const).map((t) => (
            <Button
              key={t}
              role="tab"
              aria-selected={tab === t}
              size="sm"
              variant="ghost"
              className={t === "assistant" ? "md:hidden" : ""}
              onClick={() => {
                setTab(t);
                setSide(true);
                if (t === "terminal") setTerminalFor(project.id);
              }}
            >
              {t === "assistant" ? "Assistant" : t === "preview" ? "Preview" : t === "code" ? "Code" : t === "terminal" ? "Terminal" : `Changes${project.history.length ? ` (${project.history.length})` : ""}`}
            </Button>
          ))}
        </div>
        <span className="flex-1" />
        {view !== "preview" && side && (
          <Button size="sm" variant={split ? "secondary" : "ghost"} className="hidden md:inline-flex" aria-pressed={split} onClick={() => {
              setSplit(!split);
              // On a normal-size window there's no room for the assistant too ("Show chat" brings it back).
              if (innerWidth < 1600) setChat(split);
            }}>
            <Columns2 /> Split with preview
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="hidden md:inline-flex"
          onClick={() => {
            setChat((v) => !v);
            setSide(true);
          }}
        >
          <MessageSquare /> {chat ? "Hide chat" : "Show chat"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="hidden md:inline-flex"
          onClick={() => {
            setSide((v) => !v);
            setChat(true);
          }}
        >
          {side ? <PanelRightClose /> : <PanelRightOpen />} {side ? "Hide panel" : "Show panel"}
        </Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className={`${tab === "assistant" ? "flex" : "hidden"} relative min-h-0 min-w-0 flex-col ${chat ? "md:flex" : "md:hidden"} ${side ? "w-full md:w-[min(var(--size-codechat,26rem),75%)] md:shrink-0 md:border-r" : "flex-1"}`}>
          <Kept key={aiId} id={aiId}>
            <AiPanel
              key={aiId}
              keptId={aiId}
              project={project}
              chatId={openChat}
              onChange={update}
              onChat={(id) => onSelect(project.id, id)}
              onOpen={() => {
                onSelect(project.id, openChat);
                dispatchEvent(new CustomEvent("moonc:go", { detail: "code" }));
              }}
            />
          </Kept>
          {side && <Resizer name="codechat" label="Resize the assistant" edge="right" min={260} max={1600} />}
        </div>
        <div className={`${tab === "assistant" ? "hidden" : "flex"} min-h-0 min-w-0 flex-1 ${side ? "md:flex" : "md:hidden"}`}>
          {(view === "code" || view === "changes") && <CodePanel key={project.id} project={project} mode={view} onChange={update} />}
          {hasTerminal && terminalFor === project.id && <ProjectTerminal key={`terminal:${project.id}`} projectId={project.id} active={view === "terminal"} />}
          {view === "terminal" && terminalFor !== project.id && (
            <div className="flex flex-1 items-center justify-center">
              <Button onClick={() => setTerminalFor(project.id)}>Open a terminal in {project.name}</Button>
            </div>
          )}
          {(view === "preview" || split) && (
            <div className={`relative min-h-0 min-w-0 ${view === "preview" ? "flex-1" : "hidden md:block md:w-[min(var(--size-codesplit,50%),75%)] md:shrink-0 md:border-l"}`} data-testid="code-preview">
              {view !== "preview" && <Resizer name="codesplit" label="Resize the preview" edge="left" min={240} max={2400} />}
              <PreviewPane
                key={project.id}
                project={project}
                onFix={(err) => {
                  setTab("assistant");
                  setChat(true);
                  dispatchEvent(new CustomEvent("moonc:code-fix", { detail: err }));
                }}
              />
            </div>
          )}
        </div>
      </div>
      <NewProject open={creating} onOpenChange={setCreating} onCreate={(p) => onSelect(p.id)} />
      <ProjectToolsDialog
        open={tools}
        onOpenChange={setTools}
        title={`Connectors and skills for ${project.name}`}
        value={{ connectorIds: project.connectorIds ?? [], pluginIds: project.pluginIds ?? [] }}
        onChange={(v) => update({ ...project, ...v })}
        onOpenConnectors={onOpenConnectors}
      />
    </div>
  );
}

// Errors from the server arrive as a JSON body; show only its message.
function plainError(msg: string) {
  try {
    return (JSON.parse(msg) as { error?: string }).error ?? msg;
  } catch {
    return msg;
  }
}
