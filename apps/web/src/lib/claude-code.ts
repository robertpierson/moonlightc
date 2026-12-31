"use client";

import type { UIMessage, UIMessageChunk } from "ai";
import { applyChange, folderChanges } from "./code";
import { getProject, saveProject } from "./code-store";
import { desktop } from "./desktop";
import { findLocalUrl, showLocalPreview } from "./local-preview";
import { fetchClaudeModels } from "./claude-code-models";
import { getState, updateNow } from "./store";
import { chatFolder, folderChanged } from "./chat-folder";
import { tabStep } from "./tab-step";

// Desktop app: the Claude Code CLI installed and signed in on this PC, offered as models in Chat, Cowork and Code.
// It answers on its own (Stjarna's tools, artifacts and connectors don't run for it). Never synced.

export const CLAUDE_CODE = "claude-code";


/** Show Claude Code in the model menu when it's installed on this PC, with Claude's newest models (and remove it when it isn't). */
export async function syncClaudeCode() {
  const b = desktop();
  if (!b) return;
  const { installed } = await b.claude.status();
  const models = installed ? await fetchClaudeModels() : [];
  const ids = (list?: { id: string }[]) => list?.map((m) => m.id).join();
  if (ids(getState().connections.find((c) => c.id === CLAUDE_CODE)?.models) === (installed ? ids(models) : undefined)) return;
  updateNow((s) => {
    const others = s.connections.filter((c) => c.id !== CLAUDE_CODE);
    return installed ? { ...s, connections: [...others, { id: CLAUDE_CODE, providerId: CLAUDE_CODE, label: "Claude Code (your plan)", apiKey: "", models, addedAt: Date.now() }] } : { ...s, connections: others };
  });
}

const KEY = "moonc:claude-code-sessions";
export const sessions = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};
export const remember = (chat: string, sid: string) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...sessions(), [chat]: sid }));
  } catch {}
};

export const SIGNED_OUT = "Claude Code needs you to sign in again.";
export const friendly = (msg = "", otherDevice = false) =>
  /authenticat|log ?in|expired/i.test(msg)
    ? `${SIGNED_OUT} ${otherDevice ? "On your PC, send Claude Code a message in Stjarna and press Sign in." : "Press Sign in and approve it in your browser."}`
    : /usage credits/i.test(msg)
      ? "That model needs extra usage credits on your Claude plan. Pick Sonnet or Haiku."
      : msg || "Claude Code stopped.";

const textOf = (m: UIMessage) => m.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n");

/** What to send: the new message, or (for a new Claude Code session in an ongoing chat) the conversation so far. */
export function claudePrompt(messages: UIMessage[], sid?: string) {
  const lastAt = messages.findLastIndex((m) => m.role === "user");
  const last = textOf(messages[lastAt]);
  const earlier = messages.slice(0, lastAt).filter((m) => textOf(m).trim());
  return sid || !earlier.length ? last : `Earlier in this conversation:\n\n${earlier.map((m) => `${m.role === "user" ? "Me" : "You"}: ${textOf(m)}`).join("\n\n")}\n\nNow: ${last}`;
}

/** A reply from Claude Code, in the AI SDK's chat format. Each Stjarna chat keeps its own Claude Code session. */
type Block = { type: string; text?: string; name?: string; input?: Record<string, unknown>; content?: string | { type: string; text?: string }[] };

/** Everything Claude Code wrote or got back from its tools, as plain text (to spot a dev server's address). */
export const blockText = (content: Block[] = []) =>
  content
    .map((c) => `${c.text ?? ""}\n${typeof c.content === "string" ? c.content : (c.content ?? []).map((x) => x.text ?? "").join("\n")}`)
    .join("\n");
const VERB: Record<string, string> = { Bash: "Ran", PowerShell: "Ran", Edit: "Edited", MultiEdit: "Edited", Write: "Wrote", Read: "Read", Glob: "Looked for", Grep: "Searched for", WebFetch: "Opened", WebSearch: "Searched the web for", NotebookEdit: "Edited", Task: "Started a helper for", TodoWrite: "Updated its to-do list" };
// Its steps in the shared browser tab.
const TAB_STEP: Record<string, string> = { browser_tabs: "Looked at the shared tabs", browser_read: "Read the page", browser_click: "Clicked", browser_type: "Typed in", browser_scroll: "Scrolled", browser_open: "Opened" };
/** What Claude Code said and did, as text: its words, plus one short line per step (ran a command, edited a file...). */
export function claudeText(content: Block[] = []) {
  return content
    .flatMap((c) => {
      if (c.type === "text" && c.text) return [c.text];
      if (c.type !== "tool_use" || !c.name) return [];
      const i = c.input ?? {};
      const tab = c.name.startsWith("mcp__moonlightc__") ? TAB_STEP[c.name.slice(17)] : undefined;
      if (tab) return [`*${tab}*${i.url || i.text ? ` \`${String(i.url ?? i.text).slice(0, 160).replace(/`/g, "'")}\`` : ""}`];
      // A command's own plain-English description beats the raw command; a file shows by its name, not its full path.
      if ((c.name === "Bash" || c.name === "PowerShell") && typeof i.description === "string" && i.description.trim()) return [`*${i.description.trim().split("\n")[0].slice(0, 160)}*`];
      const file = i.file_path ?? i.notebook_path;
      const what = String(file ? String(file).split(/[\\/]/).pop() : (i.command ?? i.pattern ?? i.url ?? i.query ?? i.description ?? "")).split("\n")[0].slice(0, 160);
      const verb = VERB[c.name] ?? `Used ${c.name}`;
      return [what ? `*${verb}* \`${what.replace(/`/g, "'")}\`` : `*${verb}*`];
    })
    .join("\n\n");
}

/** Brings what Claude Code did in a Code project's folder back into the project (so Preview, Code and Changes show it). */
async function collect(projectId: string) {
  const b = desktop()!;
  const cur = getProject(projectId);
  if (!cur || !b.code) return;
  const { files, skipped } = await b.code.collect(cur.id, cur.name);
  const { writes, deletes } = folderChanges(cur, files, skipped);
  if (writes.length || deletes.length) await saveProject(applyChange(getProject(projectId) ?? cur, "Claude Code changes", writes, deletes));
}

/** Replies in this window that use a tab themselves, so remote control leaves their tab steps alone. */
export const tabRuns = new Set<string>();

export function claudeCodeStream(model: string, messages: UIMessage[], chatId: string, signal?: AbortSignal, effort?: string, projectId?: string, permission?: "ask" | "auto" | "plan" | "bypass", browser = false): ReadableStream<UIMessageChunk> {
  const b = desktop()!;
  // In a Code project (and an app new enough to have project folders) Claude Code works in the project's own folder.
  const project = projectId && b.code ? getProject(projectId) : undefined;
  return new ReadableStream<UIMessageChunk>({
    start(ctl) {
      const id = crypto.randomUUID();
      const tid = `cc-${id}`;
      const once = chatId.startsWith("once-");
      // Claude Code keeps its conversations per folder, so a chat that moves to another folder starts a new one there.
      const folder = project || once ? undefined : chatFolder(chatId);
      const key = folder ? `${chatId}@${folder}` : chatId;
      const sid = once ? undefined : sessions()[key];
      const prompt = claudePrompt(messages, sid);
      let done = false;
      let wrote = false;
      // The first local site address it starts (a dev server) opens in the preview panel, once per reply.
      let previewed = "";
      ctl.enqueue({ type: "start" });
      ctl.enqueue({ type: "text-start", id: tid });
      const finish = () => {
        if (done) return;
        done = true;
        off();
        offTool?.();
        tabRuns.delete(id);
        if (folder) folderChanged();
        ctl.enqueue({ type: "text-end", id: tid });
        (project ? collect(project.id) : Promise.resolve())
          .catch((err) => ctl.enqueue({ type: "error", errorText: `Couldn't bring Claude Code's changes into the project: ${err instanceof Error ? err.message : String(err)}` }))
          .finally(() => {
            ctl.enqueue({ type: "finish" });
            ctl.close();
          });
      };
      // The tab shared in the Chrome on this PC: its steps go to the extension, under the same permission level.
      const offTool = browser
        ? b.claude.onTool?.((rid, callId, name, args) => {
            if (rid !== id) return;
            void tabStep(name, args).then((r) => b.claude.toolResult?.(callId, r));
          })
        : undefined;
      if (browser) tabRuns.add(id);
      const off = b.claude.onEvent((rid, raw) => {
        if (rid !== id || done) return;
        let e: { type?: string; subtype?: string; is_error?: boolean; session_id?: string; result?: string; usage?: { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number }; message?: { content?: Block[] } };
        try {
          e = JSON.parse(raw);
        } catch {
          return;
        }
        if (e.session_id && !once) remember(key, e.session_id);
        if (!previewed && (e.type === "assistant" || e.type === "user")) {
          const url = findLocalUrl(blockText(e.message?.content));
          if (url) previewed = showLocalPreview(url) ?? "";
        }
        const said = e.type === "assistant" ? claudeText(e.message?.content) : "";
        if (said) {
          ctl.enqueue({ type: "text-delta", id: tid, delta: (wrote ? "\n\n" : "") + said });
          wrote = true;
        }
        if (e.type === "result") {
          const u = e.usage;
          if (u) ctl.enqueue({ type: "message-metadata", messageMetadata: { spent: { inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), outputTokens: u.output_tokens ?? 0 } } });
          if (e.is_error || e.subtype !== "success") ctl.enqueue({ type: "error", errorText: friendly(e.result) });
          finish();
        }
        if (e.type === "exit") finish();
      });
      signal?.addEventListener("abort", () => {
        b.claude.stop(id);
        finish();
      });
      const perm = permission ?? getState().codePermission ?? "auto";
      if (!project)
        b.claude.run(id, prompt, sid, model, effort, perm, undefined, browser, folder).catch((err) => {
          ctl.enqueue({ type: "error", errorText: friendly((err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method '[^']*': (Error: )?/, "")) });
          finish();
        });
      else
        b.code!
          .prepare(project.id, project.name, project.files)
          .then(() => b.claude.run(id, prompt, sid, model, effort, perm, { id: project.id, name: project.name, template: project.template }, browser))
          .catch((err) => {
            ctl.enqueue({ type: "error", errorText: `Couldn't set up the project folder: ${err instanceof Error ? err.message : String(err)}` });
            finish();
          });
    },
  });
}
