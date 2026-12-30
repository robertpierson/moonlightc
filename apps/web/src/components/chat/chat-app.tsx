"use client";

import type { UIMessage } from "ai";
import { hasUnsavedChanges, nudgeUnsaved } from "@/lib/store";
import { YourComputers } from "@/components/remote/your-computers";
import { RemoteHost } from "@/components/remote/remote-host";
import { SyncRunner } from "@/components/account/sync-runner";
import { accountsEnabled, supabase } from "@/lib/supabase/client";
import { track, trackSessionStart, watchErrors } from "@/lib/analytics";
import { OPEN_SETTINGS_EVENT } from "@/lib/open-settings";
import { ConsentPrompt } from "@/components/account/consent";
import dynamic from "next/dynamic";
import { PanelLoading } from "@/components/panel-loading";

// Screens other than chat load on demand, so opening the app only downloads what chat needs.
const LocalPreviewPanel = dynamic(() => import("@/components/code/local-preview-panel").then((m) => m.LocalPreviewPanel), { loading: () => <PanelLoading /> });
const ArtifactPanel = dynamic(() => import("./artifact-panel").then((m) => m.ArtifactPanel), { loading: () => <PanelLoading /> });
const RemoteView = dynamic(() => import("@/components/remote/remote-view").then((m) => m.RemoteView), { ssr: false, loading: () => <PanelLoading /> });
const Settings = dynamic(() => import("@/components/settings/settings").then((m) => m.Settings), { loading: () => <PanelLoading /> });
const LocalModels = dynamic(() => import("@/components/desktop/local-models").then((m) => m.LocalModels), { loading: () => <PanelLoading /> });
const Automations = dynamic(() => import("@/components/desktop/automations").then((m) => m.Automations), { loading: () => <PanelLoading /> });
const CodeWorkspace = dynamic(() => import("@/components/code/code-workspace").then((m) => m.CodeWorkspace), { ssr: false, loading: () => <PanelLoading /> });
const Subscriptions = dynamic(() => import("@/components/subscriptions/subscriptions").then((m) => m.Subscriptions), { loading: () => <PanelLoading /> });
const Library = dynamic(() => import("@/components/library/library").then((m) => m.Library), { loading: () => <PanelLoading /> });
const StorageView = dynamic(() => import("@/components/remote/storage-view").then((m) => m.StorageView), { ssr: false, loading: () => <PanelLoading /> });
const Community = dynamic(() => import("@/components/community/community").then((m) => m.Community), { loading: () => <PanelLoading /> });
const Friends = dynamic(() => import("@/components/friends/friends").then((m) => m.Friends), { loading: () => <PanelLoading /> });
const AgentSidebar = dynamic(() => import("@/components/hub/agent-sidebar").then((m) => m.AgentSidebar), { ssr: false });
const Hub = dynamic(() => import("@/components/hub/hub").then((m) => m.Hub), { ssr: false, loading: () => <PanelLoading /> });
const Compare = dynamic(() => import("@/components/compare/compare").then((m) => m.Compare), { ssr: false, loading: () => <PanelLoading /> });
const Studio = dynamic(() => import("@/components/studio/studio").then((m) => m.Studio), { loading: () => <PanelLoading /> });
const Projects = dynamic(() => import("@/components/desktop/projects").then((m) => m.Projects), { loading: () => <PanelLoading /> });
const Terminals = dynamic(() => import("@/components/desktop/terminals").then((m) => m.Terminals), { ssr: false, loading: () => <PanelLoading /> });

import { Columns2, HardDrive, KeyRound, Menu, MessageSquare, SquareArrowOutUpRight, SquarePen, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { checkNewModels } from "@/lib/model-watch";
import { ThemeToggle } from "@/components/theme";
import { OfflineBanner } from "@/components/offline-banner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { findModel, getState, patchChat, saveChat, update, useStore, type Chat, type ModelRef, type StorageProblem } from "@/lib/store";
import { isAuto } from "@/lib/auto-model";
import { freePool, isFree } from "@/lib/free-models";
import type { Artifact } from "@/lib/artifacts";
import { PREVIEW_EVENT } from "@/lib/local-preview";
import { onHubFromOtherWindow, OPEN_HUB_EVENT, useHubReminders } from "@/lib/hub-tasks";
import { pump, releaseJobs, resumeJobs } from "@/lib/hub-worker";
import { postInbox } from "@/lib/inbox";
import { tick as agentTick } from "@/lib/agent-schedule";
import { availableViews, paletteSections, PhoneTabs, SectionNav, SettingsButton, WorkspaceSwitch, workspaceOf, type View, type Workspace } from "@/components/desktop/nav";
import { Resizer } from "@/components/ui/resizer";
import { CodeSidebar } from "@/components/code/code-sidebar";
import { NewProject } from "@/components/code/new-project";
import { useCodeProjects } from "@/lib/code-store";
import { CoworkAccess } from "@/components/cowork/cowork-access";
import type { SettingsSection } from "@/components/settings/settings";
import { useTheme } from "next-themes";
import { applyDistro, LookApplier, useLook } from "@/components/customize/look";
import { decodeDistro, DISTROS, matchShortcut, type Distro } from "@/lib/customize";
import { desktop } from "@/lib/desktop";
import { syncOllamaConnection } from "@/lib/ollama";
import { syncEngineConnection } from "@/lib/engine";
import { consumeMcpAuth } from "@/lib/mcp-auth-client";
import { consumeOAuthResult } from "@/lib/oauth-client";
import { finishOpenRouterSignIn, isOpenRouterReturn } from "@/lib/openrouter-auth";
import { toast } from "sonner";
import { ModHost } from "@/components/mods/mod-host";
import { AutomationRunner } from "@/components/desktop/automation-runner";
import { RenewalReminders } from "@/components/subscriptions/reminders";
import { ComputerBanner } from "@/components/desktop/computer-banner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { FileUIPart } from "ai";
import type { LaunchRequest } from "@/components/desktop/terminals";
import { ChatView } from "./chat-view";
import { KeysDialog } from "./keys-dialog";
import { ThinkingSelect } from "@/components/chat/thinking-select";
import { WorkFolder } from "@/components/chat/work-folder";
import { useDevices } from "@/components/remote/your-computers";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { isOnline } from "@/lib/remote";
import { summarize } from "@/lib/summarize";
import { syncClaudeCode } from "@/lib/claude-code";
import { offerExports } from "@/lib/find-exports";
import { serveCli } from "@/lib/cli-host";
import { checkHomeLink, connectHomePc, findHomePc, homeScreenOn, linkHomePcModels } from "@/lib/home-pc";
import { ModelPicker } from "./model-picker";
import { ModeSelect, ModesDialog, useModes } from "./modes";
import { addKit, loadKit, readyKit } from "@/lib/kits";
import { noteSource } from "@/lib/first-message";
import { CommandPalette } from "./command-palette";
import { AllChats, NEW_FOLDER_EVENT, Sidebar } from "./sidebar";

const VIEW_TITLES: Record<View, string> = { chat: "Chat", remote: "Your computer", storage: "Storage", chats: "All sessions", cowork: "Cloud", code: "Code", hub: "Stjarna Orbit", subscriptions: "Subscriptions", library: "Folders", studio: "Studio", compare: "Ask several models", terminal: "Terminal", projects: "Local projects", models: "Model library", automations: "Automations", community: "Community", friends: "Friends", settings: "Settings" };

function distroDefaultMode() {
  const s = getState();
  return [...DISTROS, ...(s.customDistros ?? [])].find((d) => d.id === s.distroId)?.defaultModeId;
}

const newChat = (): Chat => ({ id: crypto.randomUUID(), title: "", messages: [], updatedAt: Date.now() });
const noop = () => () => {};

/** The section an /app?open=… link asks for, if this device has it. "remote" has its own sign-in flow below. */
// Remembered after the address is tidied, so if the app remounts on load (sign-in, sync) it still opens that section.
// ponytail: a much later remount also lands here; clear it on first navigation if that ever bothers anyone.
let linked: View | undefined;
let linkedSettings: SettingsSection = "general";
function linkedSection(): View | undefined {
  const query = new URLSearchParams(location.search);
  const open = query.get("open");
  if (!open) return linked;
  if (query.get("section") === "appearance") linkedSettings = "appearance";
  linked = open !== "remote" && (open === "settings" || paletteSections().some((s) => s.id === open)) ? (open as View) : undefined;
  return linked;
}

/** `panel`: the Chrome extension's side panel. Only the chat; everything else opens in a full tab. */
export function ChatApp({ panel = false }: { panel?: boolean }) {
  // Local storage only exists in the browser; render after mount to avoid hydration mismatches.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  return mounted ? <Inner panel={panel} /> : <Shell />;
}

/** Server-rendered frame with the same layout as the app, so the first paint isn't blank and nothing jumps. */
function Shell() {
  return (
    <div className="flex h-dvh min-h-0" aria-busy="true">
      <aside className="hidden w-72 shrink-0 border-r bg-sidebar md:block" />
      <main id="main" className="flex min-w-0 flex-1 flex-col">
        <header className="app-bar h-12 shrink-0" />
        <div className="flex flex-1 flex-col">
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-6 text-center">
            <span aria-hidden className="mb-1 size-12 rounded-2xl bg-primary/10 ring-1 ring-primary/20" />
            <h2 className="text-[1.75rem] leading-tight font-medium tracking-[-0.02em] text-balance">What can I help with?</h2>
          </div>
          <div className="mx-auto w-full max-w-[var(--chat-width,52rem)] px-4 pb-4">
            <div className="h-[6.25rem] rounded-2xl border bg-card" />
          </div>
        </div>
      </main>
    </div>
  );
}

/** /app?chat=id: a new window opened on that chat. */
function linkedChat() {
  const id = new URLSearchParams(location.search).get("chat");
  return id ? getState().chats.find((c) => c.id === id && !c.locked) : undefined;
}

const openTab = (path: string) => void window.open(path, "_blank", "noopener");

function Inner({ panel }: { panel: boolean }) {
  const chats = useStore((s) => s.chats);
  const connections = useStore((s) => s.connections);
  const lastModel = useStore((s) => s.lastModel);
  const [draft, setDraft] = useState<Chat>(newChat);
  const [activeId, setActiveId] = useState(() => linkedChat()?.id);
  // A second window: the main one runs what must happen only once.
  const extra = !!desktop()?.extra;
  const [navOpen, setNavOpen] = useState(false);
  // Code can use the whole window (the sidebar comes back in every other section).
  const [navHidden, setNavHidden] = useState(false);
  // ?keys=1 (from onboarding) opens the key form straight away.
  const [keysOpen, setKeys] = useState(() => new URLSearchParams(location.search).has("keys"));
  // Signing in to a provider leaves the page, which a side panel can't do, so there the form opens in a full tab.
  const setKeysOpen = useCallback((open: boolean) => (panel && open ? openTab("/app?keys=1") : setKeys(open)), [panel]);
  // Desktop: Claude Code on this PC shows up as models (Chat, Cowork and Code).
  // `moonlightc` in a terminal on this PC answers with the same models.
  useEffect(() => {
    const b = desktop();
    return b ? serveCli(b) : undefined;
  }, []);
  // Chats exported from another app and downloaded to this PC are offered once.
  useEffect(() => (panel ? undefined : offerExports()), [panel]);
  // Other devices: your home PC's models (Claude Code, local ones) show up too, without a remote session.
  useEffect(() => {
    if (desktop()) {
      const sync = () => void syncClaudeCode().catch(() => {});
      sync();
      const t = setInterval(sync, 3 * 3_600_000); // new Claude models show up by themselves
      // A model downloaded with Ollama itself (outside Stjarna) shows up in the model menu within a minute,
      // and at once when you come back to the window.
      const local = () => {
        if (document.hidden) return;
        void desktop()
          ?.ollama.status()
          .then((st) => (st.running ? syncOllamaConnection() : undefined))
          .catch(() => {});
        void syncEngineConnection().catch(() => {});
      };
      local();
      const t2 = setInterval(local, 60_000);
      addEventListener("focus", local);
      return () => {
        clearInterval(t);
        clearInterval(t2);
        removeEventListener("focus", local);
      };
    }
    if (accountsEnabled) {
      // Home PC models show only while it's actually connected.
      if (!panel && getState().connections.some((c) => c.id === "home-pc")) update((s) => ({ ...s, connections: s.connections.filter((c) => c.id !== "home-pc") }));
      linkHomePcModels().catch(() => {});
      const t = setInterval(() => !document.hidden && checkHomeLink().catch(() => {}), 60_000);
      return () => clearInterval(t);
    }
  }, [panel]);
  // Desktop: offer AI keys already set up on this PC (shown masked; nothing is added until you pick them).
  useEffect(() => {
    const b = desktop();
    if (!b || b.extra) return;
    b.keys.scan().then((list) => {
      const fresh = list.filter((k) => !getState().connections.some((c) => c.apiKey === k.value));
      const sig = fresh.map((k) => k.masked).join(",");
      if (!fresh.length || localStorage.getItem("moonc:keys-offered") === sig) return;
      localStorage.setItem("moonc:keys-offered", sig);
      toast(`Found ${fresh.length} AI key${fresh.length > 1 ? "s" : ""} on this PC`, {
        description: "Review them and add the ones you want.",
        duration: 15_000,
        action: {
          label: "Review",
          onClick: () => {
            history.replaceState(null, "", `${location.pathname}?scan=1`);
            setKeysOpen(true);
          },
        },
      });
    });
  }, [setKeysOpen]);
  const [draftModel, setDraftModel] = useState<ModelRef>();
  const [draftMode, setDraftMode] = useState(() => distroDefaultMode() ?? "general");
  const look = useLook();
  const { setTheme } = useTheme();
  const [offer, setOffer] = useState<Distro | undefined>(() => {
    const raw = new URLSearchParams(location.search).get("distro");
    if (!raw) return undefined;
    try {
      return decodeDistro(raw);
    } catch {
      return undefined;
    }
  });
  const [artifact, setArtifact] = useState<Artifact>();
  // A site on this computer (a dev server Claude Code started, or /preview 5173), shown next to the chat.
  const [localPreview, setLocalPreview] = useState<string>();
  useEffect(() => {
    const open = (e: Event) => {
      setArtifact(undefined);
      setLocalPreview((e as CustomEvent<string>).detail);
    };
    addEventListener(PREVIEW_EVENT, open);
    return () => removeEventListener(PREVIEW_EVENT, open);
  }, []);
  const [modesOpen, setModesOpen] = useState(false);
  // A link like /app?open=studio opens that section from the first frame, so nothing can switch it back to Chat.
  const [view, setView] = useState<View>(() => linkedSection() ?? (linkedChat()?.workspace === "cowork" ? "cowork" : "chat"));
  const [workspace, setWorkspace] = useState<Workspace>(() => workspaceOf(view, "chat"));
  const [codeProjectId, setCodeProjectId] = useState<string>();
  const [codeChatId, setCodeChatId] = useState<string>();
  const [creatingCode, setCreatingCode] = useState(false);
  const codeProjects = useCodeProjects();
  const codeTrashCount = useStore((s) => s.codeTrash?.length ?? 0);
  const [libraryProject, setLibraryProject] = useState<string>();
  const [remoteDevice, setRemoteDevice] = useState<string>();
  const [section, setSection] = useState<SettingsSection>(() => (linkedSection(), linkedSettings));
  const [termOpened, setTermOpened] = useState(() => view === "terminal");
  const [launch, setLaunch] = useState<LaunchRequest>();
  const [pendingFiles, setPendingFiles] = useState<FileUIPart[]>();
  // "/app?q=..." (from the website's "Ask anything" box) puts that question in the message box. It's never sent by
  // itself; the person reads it and presses Send.
  // Sharing to the installed app from another app (Android's Share menu) arrives as title, text and url.
  const [sendPending, setSendPending] = useState(false);
  // Started from the Agent's "Do it on this PC": the session opens with Use this PC on.
  const [pendingPc, setPendingPc] = useState(false);
  const [pendingText, setPendingText] = useState<string | undefined>(() => {
    const p = new URLSearchParams(location.search);
    const shared = [...new Set(["title", "text", "url"].map((k) => p.get(k)?.trim()).filter(Boolean))].join("\n");
    return (p.get("q")?.trim() || shared).slice(0, 2000) || undefined;
  });
  // Then drop it from the address, so a reload doesn't put it back.
  useEffect(() => {
    noteSource();
    const u = new URL(location.href);
    const keys = ["q", "title", "text", "url", "chat"].filter((k) => u.searchParams.has(k));
    if (!keys.length) return;
    for (const k of keys) u.searchParams.delete(k);
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  }, []);
  // "/app?kit=quiz-me" (from a study kit's page or link) turns that kit on as this chat's mode. It's added to your
  // modes, so you can pick it again later.
  const [kitLink] = useState(() => new URLSearchParams(location.search).get("kit"));
  useEffect(() => {
    if (!kitLink) return;
    const u = new URL(location.href);
    u.searchParams.delete("kit");
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    let live = true;
    void loadKit(kitLink).then((k) => {
      if (!live) return;
      if (!k) {
        toast.error("That kit link doesn't work anymore. Whoever made it may have stopped sharing it.", { id: "kit" });
        return;
      }
      setDraftMode(addKit(k));
      toast.success(`${k.name} is on`, { id: "kit", description: k.first ?? "Send a message to start.", duration: 8000 });
      track("kit.used", { kit: readyKit(k.id) ? k.id : "shared" });
    });
    return () => {
      live = false;
    };
  }, [kitLink]);
  const [sideChat, setSideChat] = useState(false);
  const [remoteLive, setRemoteLive] = useState(false);
  const [remoteDevice2, setRemoteDevice2] = useState<string>();
  const [pip, setPip] = useState({ x: 16, y: 16 });
  const [draftProject, setDraftProject] = useState<string>();
  const projects = useStore((s) => s.projects) ?? [];
  const [quick] = useState(() => panel || new URLSearchParams(location.search).has("quick"));
  // Storage is full: say so once, plainly, so nobody loses chats without knowing.
  useEffect(() => {
    const on = (e: Event) => {
      const kind = (e as CustomEvent<StorageProblem>).detail;
      if (kind === "slimmed")
        toast.warning("This device's storage is full, so pictures and PDFs in your chats aren't kept after you close Stjarna. Your messages are still saved.", { id: "storage", duration: 15000 });
      else
        toast.error("This device's storage is full, so new changes won't be saved after you close Stjarna. Empty the Trash or delete old chats to free space.", { id: "storage", duration: Infinity });
    };
    addEventListener("moonc:storage", on);
    return () => removeEventListener("moonc:storage", on);
  }, []);
  // Like Discord: you can't leave Settings with unsaved changes; the Save / Reset bar shakes instead.
  const blocked = () => {
    if (view !== "settings" || !hasUnsavedChanges()) return false;
    nudgeUnsaved();
    return true;
  };
  const go = (v: View) => {
    if (panel && v !== "chat") return openTab(`/app?open=${v}`);
    if (v !== "settings" && blocked()) return;
    setView(v);
    setWorkspace((w) => workspaceOf(v, w));
    track(`feature.${v}`);
    if (v === "terminal") setTermOpened(true);
    setNavOpen(false);
  };
  const openSettings = (sec: SettingsSection) => {
    setSection(sec);
    go("settings");
  };
  const modes = useModes();
  // The browser tab and history say which section is open, not always "Chat".
  // Next.js can write the page's own title after this on a slow load, so put ours back if anything changes it.
  useEffect(() => {
    const want = `${VIEW_TITLES[view]} · Stjarna`;
    const set = () => document.title !== want && (document.title = want);
    set();
    const watch = new MutationObserver(set);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => watch.disconnect();
  }, [view]);

  // A new chat is saved after its first message; read the saved copy from then on so mode and model changes stick.
  const chat = chats.find((c) => c.id === (activeId ?? draft.id)) ?? draft;
  const saved = chats.some((c) => c.id === chat.id);
  const autoReady = useStore((s) => !!findModel(s.autoPicks?.everyday));
  const freeReady = useStore((s) => freePool(s.connections, s.freePicks).length > 0);
  // The model to really use (a Claude version that was replaced becomes the newest of its family), or undefined.
  const usable = (r?: ModelRef) => {
    if (isFree(r)) return freeReady ? r : undefined;
    if (isAuto(r)) return autoReady ? r : undefined;
    const found = findModel(r);
    return r && found ? { ...r, modelId: found.model.id } : undefined;
  };
  const chatConns = connections.filter((c) => c.models.length > 0);
  const fallback = chatConns[0] && { connectionId: chatConns[0].id, modelId: chatConns[0].models[0].id };
  const mode = modes.find((m) => m.id === (saved ? chat.modeId : draftMode)) ?? modes[0];
  const model = [chat.model, saved ? undefined : draftModel, mode.model, lastModel, fallback].map(usable).find(Boolean);
  const pickModel = (r: ModelRef) => {
    update((s) => ({ ...s, lastModel: r }));
    if (saved) patchChat(chat.id, { model: r });
    else setDraftModel(r);
  };

  const start = (c: Chat = newChat(), ws: "chat" | "cowork" = workspace === "cowork" ? "cowork" : "chat") => {
    if (blocked()) return;
    setPendingText(undefined);
    setSendPending(false);
    setPendingPc(false);
    setDraft(ws === "cowork" ? { ...c, workspace: "cowork" } : c);
    setActiveId(undefined);
    setDraftModel(undefined);
    setDraftMode(distroDefaultMode() ?? "general");
    setDraftProject(undefined);
    setArtifact(undefined);
    setView(ws);
    setWorkspace(ws);
    setNavOpen(false);
  };
  const privateChat = (on: boolean) => {
    if (blocked()) return;
    start(newChat(), "chat");
    setDraftMode(on ? "private" : (distroDefaultMode() ?? "general"));
  };
  // "Continue in a new chat": the AI summarizes the old chat and the summary waits in a new chat's message box.
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  // Back (the phone's back gesture, the browser's button, a mouse's side button) returns to the section you came
  // from, instead of leaving the app. The address stays /app; each section only adds a history step.
  const blockedRef = useRef(blocked);
  useEffect(() => {
    blockedRef.current = blocked;
  });
  useEffect(() => {
    // After Back, the step we're on already names this section, so nothing is added.
    const here = (history.state as { moonView?: View } | null)?.moonView;
    if (here === undefined) history.replaceState({ ...history.state, moonView: view }, "");
    else if (here !== view) history.pushState({ ...history.state, moonView: view }, "");
  }, [view]);
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      const v = (e.state as { moonView?: View } | null)?.moonView;
      if (!v) return;
      // Unsaved settings: stay put (the Save / Reset bar shakes) and keep the step so Back works after saving.
      if (blockedRef.current()) return history.pushState({ ...history.state, moonView: "settings" }, "");
      setView(v);
      setWorkspace((w) => workspaceOf(v, w));
      setNavOpen(false);
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    const go = async (e: Event) => {
      const old = getState().chats.find((c) => c.id === (e as CustomEvent<string>).detail);
      if (!old) return;
      const id = toast.loading("Summarizing the chat…");
      try {
        const summary = await summarize(old, "summary");
        startRef.current(newChat(), old.workspace === "cowork" ? "cowork" : "chat");
        setPendingText(`Continuing from my chat "${old.title}". Summary:

${summary}

`);
        toast.success("Summary added to a new chat. Add your next question and send.", { id });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : String(err), { id });
      }
    };
    addEventListener("moonc:continue", go);
    return () => removeEventListener("moonc:continue", go);
  }, []);
  // The empty chat's "More to try" buttons open Code or Compare.
  useEffect(() => {
    const on = (e: Event) => {
      const to = (e as CustomEvent<string>).detail;
      if (to === "code" || to === "compare") goRef.current(to);
    };
    addEventListener("moonc:go", on);
    return () => removeEventListener("moonc:go", on);
  }, []);
  // Any screen (Code, the model list) can ask for Models and keys without being handed a callback.
  useEffect(() => {
    const open = () => setKeysOpen(true);
    addEventListener("moonc:open-keys", open);
    return () => removeEventListener("moonc:open-keys", open);
  }, [setKeysOpen]);
  // New models: checked a few seconds after start and every 6 hours, with a button to switch to one.
  const pickRef = useRef(pickModel);
  useEffect(() => {
    pickRef.current = pickModel;
  });
  useEffect(() => {
    if (extra) return;
    const run = () =>
      void checkNewModels().then((found) => {
        for (const { conn, models } of found) {
          const names = models.slice(0, 3).map((m) => m.name).join(", ");
          const more = models.length > 3 ? ` and ${models.length - 3} more` : "";
          toast(`New from ${conn.label}: ${names}${more}`, {
            duration: 15000,
            action: { label: "Try it", onClick: () => pickRef.current({ connectionId: conn.id, modelId: models[0].id }) },
          });
        }
      });
    const first = setTimeout(run, 8000);
    const every = setInterval(run, 3_600_000);
    return () => (clearTimeout(first), clearInterval(every));
  }, [extra]);
  // Each tab comes back to the session you left open there.
  const lastIn = useRef<Partial<Record<"chat" | "cowork", string>>>({});
  const switchWorkspace = (w: Workspace) => {
    const isCowork = chat.workspace === "cowork";
    if (activeId) lastIn.current[isCowork ? "cowork" : "chat"] = activeId;
    if (w === "code") return go("code");
    if (w === "hub") return go("hub");
    const back = lastIn.current[w];
    if (back && back !== activeId && getState().chats.some((c) => c.id === back)) {
      if (blocked()) return;
      setActiveId(back);
      setArtifact(undefined);
      return go(w);
    }
    if (w === "cowork") return isCowork ? go("cowork") : start(newChat(), "cowork");
    return isCowork ? start(newChat(), "chat") : go("chat");
  };

  // Sign-in results for connectors arrive in the address fragment (web) or a moonlightc:// link (desktop).
  useEffect(() => {
    const finishOpenRouter = (params: URLSearchParams) =>
      finishOpenRouterSignIn(params).then(
        (n) => toast.success(`Signed in to OpenRouter: ${n} models unlocked.`),
        (e: Error) => toast.error(e.message),
      );
    trackSessionStart();
    watchErrors();
    const query = new URLSearchParams(location.search);
    if (query.has("keys")) history.replaceState(null, "", location.pathname);
    // The app icon's "Remote control my PC" shortcut.
    if (query.get("open") === "remote") {
      history.replaceState(null, "", location.pathname);
      // Every outcome says something, so the shortcut never just opens a blank chat.
      if (!accountsEnabled) toast("Remote control isn't available in this version of Stjarna.");
      else
        supabase()
          .auth.getUser()
          .then(async ({ data }) => {
            if (!data.user)
              return toast("Sign in to remote control your PC.", { action: { label: "Sign in", onClick: () => location.assign(`/signin?next=${encodeURIComponent("/app?open=remote")}`) } });
            const pc = await findHomePc();
            if (!pc) return toast("Set a home PC first: on the PC, Settings > Remote control > Make this my home PC.");
            setRemoteDevice(pc.id);
            go("remote");
          })
          .catch(() => toast.error("Couldn't reach your PC's details. Check your connection and try again."));
    }
    // Links straight to a section, like /app?open=studio, so a section can be shared or bookmarked.
    // The section itself was opened on the first render (see linkedSection); keep the history step, drop the query.
    if (linkedSection()) {
      track(`feature.${linkedSection()}`);
      history.replaceState(history.state, "", location.pathname);
    }
    if (isOpenRouterReturn(query)) {
      history.replaceState(null, "", location.pathname);
      finishOpenRouter(query);
    }
    const hash = location.hash;
    if (consumeOAuthResult(hash)) history.replaceState(null, "", location.pathname + location.search);
    if (hash.includes("mcpauth=") || hash.includes("mcperror=")) {
      history.replaceState(null, "", location.pathname + location.search);
      consumeMcpAuth(hash).then(() => openSettings("connectors"));
    }
    return desktop()?.onDeepLink((url) => {
      // From the tray panel.
      const open = /^moonlightc:\/\/open\/(chat|cowork|code|hub|projects|studio|settings)$/.exec(url)?.[1];
      if (open) return go(open as View);
      if (url.startsWith("moonlightc://openrouter")) {
        finishOpenRouter(new URL(url).searchParams);
        return;
      }
      if (url.startsWith("moonlightc://mcpauth")) {
        consumeMcpAuth(new URL(url).hash).then(() => openSettings("connectors"));
        return;
      }
      if (url.startsWith("moonlightc://oauth")) {
        consumeOAuthResult(new URL(url).hash);
        openSettings("connectors");
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on open; openSettings only sets state
  }, []);
  // Hub reminders pop up while the app is open; their "Open Hub" button lands here.
  useHubReminders((t) => postInbox({ from: "moonc", text: `Reminder: ${t.text}`, taskId: t.id, kind: "reminder" }));
  // The Agent's jobs keep going on any tab; ones cut off by a reload start again. Repeating jobs and the morning
  // brief run on time while the app is open.
  useEffect(() => {
    if (extra) {
      addEventListener("pagehide", releaseJobs);
      return () => removeEventListener("pagehide", releaseJobs);
    }
    resumeJobs();
    agentTick();
    const t = setInterval(() => agentTick(), 30_000);
    const off = onHubFromOtherWindow(pump);
    return () => (clearInterval(t), off());
  }, [extra]);
  useEffect(() => {
    const open = () => go("hub");
    window.addEventListener(OPEN_HUB_EVENT, open);
    return () => window.removeEventListener(OPEN_HUB_EVENT, open);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go only sets state
  }, []);
  // Hints elsewhere in the app can open a Settings section directly (see lib/open-settings).
  useEffect(() => {
    const open = (e: Event) => openSettings((e as CustomEvent<SettingsSection>).detail);
    window.addEventListener(OPEN_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, open);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openSettings only sets state
  }, []);
  // Drop ?distro= from the address once read, so reloading doesn't offer it again.
  useEffect(() => {
    if (new URLSearchParams(location.search).has("distro")) history.replaceState(null, "", location.pathname);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (matchShortcut(e, look.shortcuts.newChat)) {
        e.preventDefault();
        start();
      }
      if (desktop()?.newWindow && matchShortcut(e, "mod+n")) {
        e.preventDefault();
        void desktop()?.newWindow?.();
      }
      // Ctrl+Shift+N: new folder. Ctrl+1/2/3: Chat, Agent, Today.
      if (matchShortcut(e, "mod+shift+n")) {
        e.preventDefault();
        if (workspace !== "chat") switchWorkspace("chat");
        setTimeout(() => dispatchEvent(new Event(NEW_FOLDER_EVENT)), 0);
      }
      const tab = (["chat", "cowork", "hub"] as const)[["1", "2", "3"].indexOf(e.key)];
      if (tab && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        switchWorkspace(tab);
      }
      // Ctrl+, (Cmd+, on a Mac) opens Settings, as in most desktop apps.
      if (matchShortcut(e, "mod+,")) {
        e.preventDefault();
        openSettings(section);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  // A file dropped anywhere but a drop zone (the chat, a file picker) made the browser open it in place of the app,
  // throwing away whatever was on screen. Refuse those drops instead.
  useEffect(() => {
    const refuse = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
      if (e.target instanceof Element && e.target.closest('input[type="file"]')) return;
      e.preventDefault();
      if (e.type === "dragover") e.dataTransfer.dropEffect = "none";
    };
    addEventListener("dragover", refuse);
    addEventListener("drop", refuse);
    return () => {
      removeEventListener("dragover", refuse);
      removeEventListener("drop", refuse);
    };
  }, []);

  const branch = (messages: UIMessage[]) => {
    const src = getState().chats.find((c) => c.id === chat.id) ?? chat;
    // The branch stays where the chat was: in its project (so its instructions and files still apply), with Cowork
    // sessions, and behind the chat PIN if the chat was locked.
    const c: Chat = { ...newChat(), title: `${src.title || "Chat"} (branch)`, titled: true, model, modeId: mode.id, projectId: src.projectId, workspace: src.workspace, locked: src.locked, messages };
    saveChat(c);
    setActiveId(c.id);
  };

  // The chat itself, shown in Chat/Cowork, and in a side panel during remote control.
  const chatView = (
    <ChatView
      key={chat.id}
      actions={{ newChat: () => start(), privateChat: () => privateChat(true), pickModel }}
      cowork={view === "cowork" || view === "remote" || view === "storage"}
      panel={panel}
      chat={chat}
      model={model}
      mode={mode}
      modeSlot={(started) => (
        <>
        {projects.length > 0 && !panel && (
          <Select
            value={(saved ? chat.projectId : (draftProject)) ?? "none"}
            onValueChange={(v) => {
              const id = v === "none" ? undefined : v;
              if (saved) patchChat(chat.id, { projectId: id });
              else setDraftProject(id);
            }}
          >
            <SelectTrigger size="sm" aria-label="Project" className="h-8 w-auto max-w-40 gap-1 border-0 bg-transparent shadow-none dark:bg-transparent">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No project</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {!panel && (
          <ModeSelect
            value={mode.id}
            lockPrivate={saved || started}
            onChange={(id) => (saved ? patchChat(chat.id, { modeId: id }) : setDraftMode(id))}
          />
        )}
        {chatConns.length > 0 && (
          <>
            <ModelPicker compact id="composer-model" value={model} onChange={(r) => (panel ? pickModel(r) : saved ? patchChat(chat.id, { model: r }) : setDraftModel(r))} />
            <ThinkingSelect />
            {!panel && <WorkFolder chatId={chat.id} model={model} />}
          </>
        )}
        </>
      )}
      onBranch={branch}
      onCompare={(text) => {
        void import("@/components/compare/compare").then((m) => {
          m.setComparePrompt(text);
          go("compare");
        });
      }}
      onOpenKeys={() => setKeysOpen(true)}
      onOpenArtifact={setArtifact}
      initialFiles={pendingFiles}
      initialText={pendingText}
      sendInitial={sendPending}
      useComputer={pendingPc}
      bigInput={look.bigInput}
      projectId={saved ? chat.projectId : (draftProject)}
    />
  );

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col" data-workspace={workspace}>
      {!panel && (
        <div className="grid gap-2 p-2 pb-0">
          <WorkspaceSwitch workspace={workspace} onChange={switchWorkspace} hidden={look.hidden} />
          <SectionNav workspace={workspace} view={view} onChange={go} hidden={look.hidden} />
        </div>
      )}
      {/* Settings opened from Orbit keeps Orbit's own list, not the chat list. */}
      {workspace === "hub" ? (
        <AgentSidebar
          onPick={() => go("hub")} onMemory={() => openSettings("memory")} />
      ) : (
        <Sidebar
          top={
            workspace === "cowork" && accountsEnabled ? (
              <>
              <button
                onClick={() => go("storage")}
                aria-current={view === "storage" ? "page" : undefined}
                className="mb-1 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-accent aria-[current=page]:bg-accent"
              >
                <HardDrive className="size-4 shrink-0" /> Storage
              </button>
              <YourComputers
                activeId={view === "remote" ? remoteDevice : undefined}
                onOpen={(id) => {
                  setRemoteDevice(id);
                  go("remote");
                }}
              />
              </>
            ) : undefined
          }
          workspace={workspace === "cowork" ? "cowork" : "chat" /* Code shows the Chat list */}
          activeId={saved && view === (workspace === "cowork" ? "cowork" : "chat") ? chat.id : undefined}
          onSelect={(id) => {
            if (blocked()) return;
            setActiveId(id);
            setArtifact(undefined);
            setView(workspace === "cowork" ? "cowork" : "chat");
            setNavOpen(false);
          }}
          codeFolders={
            !panel && (codeProjects.length || codeTrashCount) ? (
              <CodeSidebar
                embedded
                projectId={view === "code" ? codeProjectId : undefined}
                chatId={view === "code" ? codeChatId : undefined}
                onSelect={(id, chatId) => {
                  setCodeProjectId(id);
                  setCodeChatId(chatId);
                  go("code");
                  setNavOpen(false);
                }}
              />
            ) : undefined
          }
          onNewCode={panel ? undefined : () => setCreatingCode(true)}
          onNew={() => start()}
          onAllChats={() => go("chats")}
          onOpenProject={(id) => {
            setLibraryProject(id);
            go("library");
          }}
        />
      )}
      {!panel && <SettingsButton active={view === "settings"} onClick={() => openSettings(section)} onProfile={() => openSettings("profile")} />}
      <NewProject
        open={creatingCode}
        onOpenChange={setCreatingCode}
        onCreate={(p) => {
          setCodeProjectId(p.id);
          setCodeChatId(undefined);
          go("code");
        }}
      />
    </div>
  );

  return (
    <TooltipProvider>
      <LookApplier />
      <ModHost />
      {!extra && (
        <>
          <AutomationRunner />
          <RenewalReminders />
          <ConsentPrompt />
        </>
      )}
      {accountsEnabled && <SyncRunner />}
      {accountsEnabled && desktop() && !extra && <RemoteHost />}
      {offer && (
        <div role="dialog" aria-label="Apply shared distro" className="fixed inset-x-0 top-0 z-50 flex flex-wrap items-center gap-3 border-b bg-popover p-3 text-sm shadow">
          <span className="flex-1">
            Someone shared a setup with you: <strong>{offer.name}</strong>. It only changes how Stjarna looks and which sections you see.
          </span>
          <Button size="sm" onClick={() => (applyDistro(offer, setTheme), setOffer(undefined))}>
            Apply {offer.name}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOffer(undefined)}>
            Not now
          </Button>
        </div>
      )}
      {/* Keyboard users land here first, so they don't have to Tab through the whole sidebar to start typing. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-3 focus:ring-ring/50"
        onClick={(e) => {
          e.preventDefault();
          const box = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]');
          if (box) box.focus();
          else document.getElementById("main")?.focus();
        }}
      >
        {view === "chat" || view === "cowork" ? "Skip to message box" : "Skip to main content"}
      </a>
      <div className={`flex h-dvh min-h-0 ${look.sidebarSide === "right" ? "flex-row-reverse" : ""}`}>
        {!quick && !(view === "code" && navHidden) && (
          <aside className={`glass-rim relative hidden w-[min(var(--size-sidebar,18rem),45vw)] shrink-0 md:block bg-sidebar ${look.sidebarSide === "right" ? "border-l" : "border-r"}`}>
            {sidebar}
            <Resizer name="sidebar" label="Resize the sidebar" edge={look.sidebarSide === "right" ? "left" : "right"} min={200} max={640} />
          </aside>
        )}
        <Sheet open={navOpen} onOpenChange={setNavOpen}>
          {/* The close button sits just outside the panel, so it never covers the Chat / Agent / Hub switcher. */}
          <SheetContent side="left" className="w-72 p-0 bg-sidebar [&_[data-slot=sheet-close]]:-right-11 [&_[data-slot=sheet-close]]:bg-background [&_[data-slot=sheet-close]]:shadow-md">
            <SheetTitle className="sr-only">Chats</SheetTitle>
            {sidebar}
          </SheetContent>
        </Sheet>

        <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          <ComputerBanner />
          <OfflineBanner />
          {view !== "chat" && view !== "cowork" && !quick && (
            <header className="flex h-12 shrink-0 items-center gap-1 border-b px-2 md:hidden">
              <Button variant="ghost" size="icon" aria-label="Open menu" onClick={() => setNavOpen(true)}>
                <Menu />
              </Button>
              <span className="font-semibold">{VIEW_TITLES[view]}</span>
            </header>
          )}
          {view === "settings" && <Settings section={section} onSection={setSection} availableViews={availableViews()} onClose={() => go(workspace)} onChat={() => go("chat")} />}
          {remoteDevice && (
            // Remote control stays connected when you go elsewhere: then it floats as a small picture you can move
            // and resize (watch only), until you come back.
            <div
              className={view === "remote" ? `relative flex min-h-0 flex-1 ${remoteDevice2 ? "flex-col md:flex-row" : ""}` : remoteLive ? "fixed z-40 overflow-hidden rounded-xl border bg-card shadow-xl [resize:both]" : "hidden"}
              style={view === "remote" ? undefined : { right: pip.x, bottom: pip.y, width: 360, height: 240, minWidth: 220, minHeight: 150, maxWidth: "90vw", maxHeight: "80vh" }}
              onPointerDown={(e) => {
                if (view === "remote" || !(e.target as HTMLElement).closest("[data-pip-handle]") || (e.target as HTMLElement).closest("button")) return;
                // The window is placed from the bottom-right corner, so moving the pointer right/down shrinks the offsets.
                const start = { cx: e.clientX, cy: e.clientY, x: pip.x, y: pip.y };
                const move = (m: PointerEvent) => setPip({ x: Math.max(0, start.x - (m.clientX - start.cx)), y: Math.max(0, start.y - (m.clientY - start.cy)) });
                const up = () => {
                  removeEventListener("pointermove", move);
                  removeEventListener("pointerup", up);
                };
                addEventListener("pointermove", move);
                addEventListener("pointerup", up);
              }}
            >
              <RemoteView
                key={remoteDevice}
                deviceId={remoteDevice}
                mini={view !== "remote"}
                onLive={setRemoteLive}
                onOpen={() => go("remote")}
                onClose={() => {
                  setRemoteDevice(undefined);
                  setRemoteLive(false);
                }}
                onSetup={() => openSettings("account")}
                extra={
                  <>
                    {!remoteDevice2 && <SplitPicker current={remoteDevice} onPick={setRemoteDevice2} />}
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-pressed={sideChat}
                      onClick={() => {
                        // The AI beside the screen works like Cowork: it gets the home PC's screen, files and commands.
                        if (!sideChat && !homeScreenOn()) findHomePc().then((d) => d && connectHomePc(d)).catch(() => {});
                        setSideChat((v) => !v);
                      }}
                    >
                      <MessageSquare /> {sideChat ? "Close chat" : "Chat"}
                    </Button>
                  </>
                }
              />
              {/* Split screen: a second PC beside the first, each with its own connection and controls. */}
              {view === "remote" && remoteDevice2 && (
                <div className="flex min-h-0 flex-1 border-t md:border-t-0 md:border-l">
                  <RemoteView
                    key={`split:${remoteDevice2}`}
                    deviceId={remoteDevice2}
                    onSetup={() => openSettings("account")}
                    extra={
                      <Button size="sm" variant="secondary" onClick={() => setRemoteDevice2(undefined)}>
                        <X /> Close split
                      </Button>
                    }
                  />
                </div>
              )}
              {view === "remote" && sideChat && (
                <aside aria-label="Chat beside remote control" className="fixed inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l bg-background md:relative md:inset-auto md:z-auto md:w-[min(var(--size-sidechat,24rem),60%)] md:max-w-none">
                  <Resizer name="sidechat" label="Resize the chat" edge="left" min={260} max={1200} />
                  <div className="flex justify-end border-b p-1 md:hidden">
                    <Button size="sm" variant="ghost" onClick={() => setSideChat(false)}>
                      Close chat
                    </Button>
                  </div>
                  {chatView}
                </aside>
              )}
            </div>
          )}
          {view === "code" && <CodeWorkspace
              projectId={codeProjectId}
              chatId={codeChatId}
              sidebarHidden={navHidden}
              onToggleSidebar={() => setNavHidden((v) => !v)}
              onSelect={(id, chatId) => {
                setCodeProjectId(id);
                setCodeChatId(chatId);
              }} onConnectGitHub={() => openSettings("connectors")} onOpenConnectors={() => openSettings("connectors")} />}
          {view === "chats" && (
            <AllChats
              workspace={workspace === "cowork" ? "cowork" : "chat"}
              activeId={saved ? chat.id : undefined}
              onSelect={(id) => {
                setActiveId(id);
                go(workspace === "cowork" ? "cowork" : "chat");
              }}
              onNew={() => start()}
            />
          )}
          {view === "subscriptions" && <Subscriptions onConnectGoogle={() => openSettings("connectors")} />}
          {view === "models" && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto max-w-5xl px-4 py-6">
                <LocalModels onChat={() => go("chat")} />
              </div>
            </div>
          )}
          {view === "automations" && (
            <Automations
              onOpenChat={(id) => {
                setActiveId(id);
                go("chat");
              }}
            />
          )}
          {view === "library" && (
            <Library
              selectedId={libraryProject}
              onSelectProject={setLibraryProject}
              onOpenProject={(id) => {
                start(newChat(), "chat");
                setDraftProject(id);
              }}
              onOpenChat={(id) => {
                setActiveId(id);
                go("chat");
              }}
              onOpenConnectors={() => openSettings("connectors")}
            />
          )}
          {view === "storage" && <StorageView onSetup={() => openSettings("account")} />}
          {view === "community" && <Community onSignIn={() => openSettings("account")} />}
          {view === "friends" && <Friends onSignIn={() => openSettings("account")} />}
          {view === "hub" && (
            <Hub
              onMemory={() => openSettings("memory")}
              onChat={(text, send) => {
                start(newChat(), "chat");
                if (text) setPendingText(text);
                if (send) setSendPending(true);
              }}
              onAgent={(text, send, pc) => {
                start(newChat(), "cowork");
                if (text) setPendingText(text);
                if (send) setSendPending(true);
                if (pc) setPendingPc(true);
              }}
              onGo={(v, text) => {
                if (v === "compare" && text) void import("@/components/compare/compare").then((m) => (m.setComparePrompt(text), go("compare")));
                else go(v);
              }}
              onOpenChat={(id) => {
                const c = chats.find((x) => x.id === id);
                setActiveId(id);
                go(c?.workspace === "cowork" ? "cowork" : "chat");
              }}
              onConnect={() => setKeysOpen(true)}
            />
          )}
          {view === "compare" && (
            <Compare
              onOpenKeys={() => setKeysOpen(true)}
              onOpenChat={(id) => {
                setActiveId(id);
                go("chat");
              }}
            />
          )}
          {view === "studio" && (
            <Studio
              onOpenKeys={() => setKeysOpen(true)}
              onSendToChat={async (item) => {
                const url = await new Promise<string>((r) => {
                  const fr = new FileReader();
                  fr.onload = () => r(fr.result as string);
                  fr.readAsDataURL(item.blob);
                });
                start();
                setPendingFiles([{ type: "file", mediaType: item.mediaType, filename: `studio-${item.id.slice(0, 8)}.png`, url }]);
              }}
            />
          )}
          {view === "projects" && (
            <Projects
              onResume={(command, cwd, title) => {
                setLaunch((l) => ({ id: (l?.id ?? 0) + 1, command, cwd, title }));
                go("terminal");
              }}
            />
          )}
          {termOpened && (
            <div className={view === "terminal" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
              <Terminals request={launch} />
            </div>
          )}
          {(view === "chat" || view === "cowork") && (<>
          <header className="app-bar flex h-12 shrink-0 items-center gap-1 px-2">
            <Button variant="ghost" size="icon" className={panel ? "" : quick ? "hidden" : "md:hidden"} aria-label="Open menu" onClick={() => setNavOpen(true)}>
              <Menu />
            </Button>
            <span className="min-w-0 truncate px-2 text-sm font-medium">{saved && chat.title ? chat.title : "Stjarna"}</span>
            <div className="ml-auto flex items-center">
              {panel ? (
                <>
                  <Button variant="ghost" size="icon" aria-label="New chat" onClick={() => start()}>
                    <SquarePen />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Open Stjarna in a tab" onClick={() => openTab("/app")}>
                    <SquareArrowOutUpRight />
                  </Button>
                </>
              ) : (
                <>
                  {/* Nothing in it is saved or remembered. On a chat with messages it opens a new one. */}
                  <Button variant="ghost" size="sm" aria-pressed={!!mode.private} title={mode.private ? "Back to a normal chat" : "Private chat: not saved, no memory used"} className="aria-pressed:bg-accent aria-pressed:font-medium" onClick={() => privateChat(!mode.private)}>
                    Private
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Models and keys" onClick={() => setKeysOpen(true)}>
                    <KeyRound />
                  </Button>
                  <ThemeToggle />
                </>
              )}
            </div>
          </header>
          {view === "cowork" && (
            <CoworkAccess
              onOpenSettings={openSettings}
              onOpenScreen={(id) => {
                setRemoteDevice(id);
                go("remote");
              }}
            />
          )}
          {chatView}
          </>)}
          {(view === "chat" || view === "cowork" || view === "hub" || view === "code" || view === "compare") && !quick && <PhoneTabs workspace={workspace} onChange={switchWorkspace} hidden={look.hidden} />}
        </main>
        {localPreview && !artifact && (
          <aside className="fixed inset-0 z-40 md:relative md:inset-auto md:z-auto md:w-[min(var(--size-site,50%),75%)] md:shrink-0 md:border-l">
            <Resizer name="site" label="Resize the preview" edge="left" min={280} max={2400} />
            <LocalPreviewPanel key={localPreview} url={localPreview} onChange={setLocalPreview} onClose={() => setLocalPreview(undefined)} />
          </aside>
        )}
        {artifact && (
          <aside className="fixed inset-0 z-40 md:relative md:inset-auto md:z-auto md:w-[min(var(--size-artifact,45%),75%)] md:shrink-0 md:border-l">
            <Resizer name="artifact" label="Resize the artifact" edge="left" min={280} max={2400} />
            <ArtifactPanel key={artifact.code} artifact={artifact} onClose={() => setArtifact(undefined)} />
          </aside>
        )}
      </div>
      <KeysDialog open={keysOpen} onOpenChange={setKeysOpen} />
      <ModesDialog open={modesOpen} onOpenChange={setModesOpen} />
      <CommandPalette
        actions={{
          newChat: () => start(),
          openChat: (id) => {
            setActiveId(id);
            setArtifact(undefined);
            setView("chat");
          },
          pickModel,
          openKeys: () => setKeysOpen(true),
          openModes: () => setModesOpen(true),
          openSettings: () => openSettings("general"),
          goTo: (id) => (id === "chat" || id === "cowork" || id === "code" ? switchWorkspace(id) : go(id as View)),
        }}
        sections={paletteSections(look.hidden)}
      />
    </TooltipProvider>
  );
}

/** Remote control: open another of your online PCs beside this one. */
function SplitPicker({ current, onPick }: { current: string; onPick: (id: string) => void }) {
  const others = useDevices().filter((d) => d.id !== current && d.remote_enabled && isOnline(d));
  if (!others.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="secondary">
          <Columns2 /> Split screen
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {others.map((d) => (
          <DropdownMenuItem key={d.id} onSelect={() => onPick(d.id)}>
            {d.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
