"use client";

import { Blocks, Bot, Clock, Code2, Columns2, Users, Cpu, FolderGit2, FolderOpen, MessageSquare, Palette, Receipt, Search, Settings as SettingsIcon, Sun, SquareTerminal, LayoutGrid } from "lucide-react";
import type { ViewId } from "@/lib/customize";
import { desktop } from "@/lib/desktop";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { accountsEnabled, useUser } from "@/lib/supabase/client";
import { Avatar } from "@/components/settings/avatar";
import { useSyncExternalStore } from "react";
import { OPEN_PALETTE } from "@/components/chat/command-palette";
import { useLook } from "@/components/customize/look";
import { prettyShortcut } from "@/lib/customize";

const noSubscribe = () => () => {};

export type View = "everything" | "chat" | "remote" | "storage" | "community" | "friends" | "chats" | "library" | "studio" | "compare" | "subscriptions" | "automations" | "cowork" | "code" | "terminal" | "projects" | "models" | "settings" | "hub";
/** Three tabs: Chat (Code lives inside it), Agent ("cowork" inside the app) and Hub. */
export type Workspace = "chat" | "cowork" | "code" | "hub";

/** Which of the three modes a screen belongs to (Settings keeps whichever mode you came from). */
export function workspaceOf(v: View, previous: Workspace): Workspace {
  if (v === "code" || v === "terminal" || v === "projects") return "code";
  if (v === "cowork" || v === "remote" || v === "storage") return "cowork";
  // All chats lives inside Today, so Today stays the current tab there.
  if (v === "hub" || v === "everything") return "hub";
  if (v === "settings") return previous;
  return "chat";
}

type Item = { id: View; label: string; icon: React.ReactNode; desktopOnly?: boolean; needsAccounts?: boolean };
// Compare, Code and folders live inside Chat itself now (composer menu, sidebar + menu), so they aren't listed here.
const CHAT_ITEMS: Item[] = [
  { id: "models", label: "Model library", icon: <Cpu />, desktopOnly: true },
  { id: "terminal", label: "Terminal", icon: <SquareTerminal />, desktopOnly: true },
  { id: "studio", label: "Studio", icon: <Palette /> },
  { id: "community", label: "Community", icon: <Blocks />, needsAccounts: true },
];
// Reachable from the command palette and links, not the sidebar.
const CODE_ITEMS: Item[] = [
  { id: "code", label: "Code", icon: <Code2 /> },
  { id: "compare", label: "Compare", icon: <Columns2 /> },
  { id: "library", label: "Folders", icon: <FolderOpen /> },
  { id: "projects", label: "Local projects", icon: <FolderGit2 />, desktopOnly: true },
  { id: "subscriptions", label: "Subscriptions", icon: <Receipt /> },
  { id: "friends", label: "Friends", icon: <Users />, needsAccounts: true },
  { id: "automations", label: "Automations", icon: <Clock />, desktopOnly: true },
];

/** Sections this device can show (desktop-only ones need the desktop app), for Settings > Appearance. */
export const availableViews = (): ViewId[] => ["chat", ...[...CHAT_ITEMS, ...CODE_ITEMS].filter((i) => (!!desktop() || !i.desktopOnly) && (accountsEnabled || !i.needsAccounts)).map((i) => i.id as ViewId)];

/** Every place the command palette can jump to on this device, in sidebar order, minus sections hidden in Appearance. */
export function paletteSections(hidden: string[] = []): { id: View; label: string }[] {
  const isDesktop = !!desktop();
  const modes: { id: View; label: string }[] = [
    { id: "chat", label: "Chat" },
    { id: "cowork", label: "Agent" },
    { id: "hub", label: "Today" },
    { id: "everything", label: "All chats" },
  ];
  const items = [...CHAT_ITEMS, ...CODE_ITEMS]
    .filter((i) => (isDesktop || !i.desktopOnly) && (accountsEnabled || !i.needsAccounts))
    .map((i) => ({ id: i.id, label: i.label }));
  return [...modes, ...items].filter((i) => i.id === "chat" || !hidden.includes(i.id));
}

/** Chat (with Code inside), Agent and Hub. */
export function WorkspaceSwitch({ workspace, onChange, hidden = [] }: { workspace: Workspace; onChange: (w: Workspace) => void; hidden?: string[] }) {
  const tabs = [
    // Each tab keeps its own color on its icon and underline, so you see where you are at a glance.
    { id: "chat" as const, label: "Chat", icon: <MessageSquare />, key: "1", tone: "[&_svg]:text-violet-600 dark:[&_svg]:text-violet-400 after:bg-violet-500" },
    { id: "cowork" as const, label: "Agent", icon: <Bot />, key: "2", tone: "[&_svg]:text-amber-600 dark:[&_svg]:text-amber-400 after:bg-amber-500" },
    { id: "hub" as const, label: "Today", icon: <Sun />, key: "3", tone: "[&_svg]:text-sky-600 dark:[&_svg]:text-sky-400 after:bg-sky-500" },
  ].filter((t) => t.id !== "cowork" || !hidden.includes(t.id));
  const current = workspace === "code" ? "chat" : workspace;
  return (
    <div aria-label="Mode" role="group" className="grid gap-1 rounded-lg bg-muted p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((t) => (
        <button
          key={t.id}
          aria-current={current === t.id ? "page" : undefined}
          onClick={() => onChange(t.id)}
          title={`${t.label} (Ctrl+${t.key})`}
          className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 pt-1.5 pb-2 text-xs font-medium text-muted-foreground after:absolute after:inset-x-3 after:bottom-0.5 after:h-0.5 after:rounded-full after:opacity-0 hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm aria-[current=page]:ring-1 aria-[current=page]:ring-border aria-[current=page]:after:opacity-100 [&_svg]:size-4 [&_svg]:shrink-0 ${current === t.id ? t.tone : ""}`}
        >
          {t.icon}
          <span className="max-w-full truncate">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Inside the Today tab: your day, or every chat and agent task in one list. */
export function TodayViews({ view, onChange }: { view: View; onChange: (v: "hub" | "everything") => void }) {
  const views = [
    { id: "hub" as const, label: "Today", icon: <Sun /> },
    { id: "everything" as const, label: "All chats", icon: <LayoutGrid /> },
  ];
  return (
    <div className="shrink-0 border-b px-4 sm:px-8">
      <div role="tablist" aria-label="In Today" className="mx-auto flex w-full max-w-5xl gap-1 py-2">
        {views.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={view === v.id}
            onClick={() => onChange(v.id)}
            className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground aria-selected:bg-muted aria-selected:font-medium aria-selected:text-foreground [&_svg]:size-4"
          >
            {v.icon} {v.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * On phones the three tabs also sit along the bottom edge, where a thumb reaches them, so switching between Chat,
 * Agent and Hub doesn't need the menu. Hidden on wider screens (the sidebar has them) and on short screens such as a
 * phone held sideways or with the keyboard open, where every line of height goes to the conversation.
 */
export function PhoneTabs({ workspace, onChange, hidden = [] }: { workspace: Workspace; onChange: (w: Workspace) => void; hidden?: string[] }) {
  const tabs = [
    { id: "chat" as const, label: "Chat", icon: <MessageSquare /> },
    { id: "cowork" as const, label: "Agent", icon: <Bot /> },
    { id: "hub" as const, label: "Today", icon: <Sun /> },
  ].filter((t) => t.id !== "cowork" || !hidden.includes(t.id));
  const current = workspace === "code" ? "chat" : workspace;
  return (
    <nav aria-label="Tabs" className="grid shrink-0 border-t bg-background md:hidden [@media(max-height:560px)]:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((t) => (
        <button
          key={t.id}
          aria-current={current === t.id ? "page" : undefined}
          onClick={() => onChange(t.id)}
          className="grid min-h-14 place-items-center content-center gap-0.5 text-xs font-medium text-muted-foreground aria-[current=page]:text-foreground [&_svg]:size-5 aria-[current=page]:[&_svg]:text-violet-600 dark:aria-[current=page]:[&_svg]:text-violet-300"
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </nav>
  );
}

/** The extra sections for the current mode (chat things in Chat, code things in Code). */
export function SectionNav({ workspace, view, onChange, hidden = [] }: { workspace: Workspace; view: View; onChange: (v: View) => void; hidden?: string[] }) {
  const isDesktop = !!desktop();
  const user = useUser();
  // Friends is only a sign-in screen until you're signed in, so signed-out visitors don't see it in the list.
  const items = (workspace === "code" || workspace === "chat" ? CHAT_ITEMS : []).filter(
    (i) => (isDesktop || !i.desktopOnly) && (accountsEnabled || !i.needsAccounts) && !(i.id === "friends" && user === null) && !hidden.includes(i.id),
  );
  if (!items.length) return null;
  return (
    <nav aria-label="Sections" className="grid gap-0.5">
      {items.map((i) => (
        <button
          key={i.id}
          aria-current={view === i.id ? "page" : undefined}
          onClick={() => onChange(i.id)}
          className="flex items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-accent aria-[current=page]:bg-accent [&_svg]:size-4"
        >
          {i.icon} {i.label}
        </button>
      ))}
    </nav>
  );
}

/** Bottom of the sidebar: your profile (opens Profile) and Settings. */
export function SettingsButton({ active, onClick, onProfile }: { active: boolean; onClick: () => void; onProfile: () => void }) {
  const name = useStore((s) => s.profile?.name?.trim());
  const user = useUser();
  const mac = useSyncExternalStore(noSubscribe, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);
  const keys = prettyShortcut(useLook().shortcuts.palette, mac);
  return (
    <div className="flex items-center gap-1 border-t p-2">
      {accountsEnabled && user === null ? (
        <Link href="/signin?next=/app" title="Sign in to sync your chats" className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-accent">
          {/* Signed out in a browser: nothing personal shows (the desktop app is your own PC). */}
          <Avatar anon={!desktop()} />
          <span className="truncate">{(desktop() && name) || "Sign in"}</span>
        </Link>
      ) : (
        <button onClick={onProfile} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-accent">
          <Avatar />
          <span className="truncate">{name || user?.email || "Add your name"}</span>
        </button>
      )}
      {/* The command palette was keyboard-only, so most people never found it. */}
      <button
        aria-label="Search everything"
        title={`Search chats, sections and models (${keys})`}
        onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE))}
        className="flex items-center rounded-md p-2 hover:bg-accent [&_svg]:size-4"
      >
        <Search />
      </button>
      <button
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className="flex items-center gap-1.5 rounded-md px-2.5 py-2 text-sm hover:bg-accent aria-[current=page]:bg-accent [&_svg]:size-4"
      >
        <SettingsIcon /> Settings
      </button>
    </div>
  );
}
