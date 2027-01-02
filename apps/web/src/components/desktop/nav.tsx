"use client";

import { Search } from "lucide-react";
import type { ViewId } from "@/lib/customize";
import { desktop } from "@/lib/desktop";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { accountsEnabled, useUser } from "@/lib/supabase/client";
import { Avatar } from "@/components/settings/avatar";
import { useState, useSyncExternalStore } from "react";
import { OPEN_PALETTE } from "@/components/chat/command-palette";
import { useLook } from "@/components/customize/look";
import { prettyShortcut } from "@/lib/customize";
import { tabHint } from "@/lib/explainers";

const noSubscribe = () => () => {};

export type View = "chat" | "remote" | "storage" | "community" | "friends" | "chats" | "library" | "studio" | "subscriptions" | "automations" | "cowork" | "code" | "terminal" | "projects" | "models" | "settings" | "hub";
/** Three tabs: Chat (Code lives inside it), Cloud ("cowork" inside the app) and Orbit ("hub"). */
export type Workspace = "chat" | "cowork" | "code" | "hub";

/** Which of the three modes a screen belongs to (Settings keeps whichever mode you came from). */
export function workspaceOf(v: View, previous: Workspace): Workspace {
  if (v === "code" || v === "terminal" || v === "projects") return "code";
  if (v === "cowork" || v === "remote" || v === "storage") return "cowork";
  if (v === "hub") return "hub";
  if (v === "settings") return previous;
  // Cloud has its own list and Trash. Counting this page as Chat threw you out of Cloud and showed the wrong Trash.
  if (v === "chats") return previous === "cowork" ? "cowork" : "chat";
  return "chat";
}

type Item = { id: View; label: string; desktopOnly?: boolean; needsAccounts?: boolean };
// Code and folders live inside Chat itself now (composer menu, sidebar + menu), so they aren't listed here.
const CHAT_ITEMS: Item[] = [
  { id: "models", label: "Model library", desktopOnly: true },
  { id: "terminal", label: "Terminal", desktopOnly: true },
  { id: "studio", label: "Studio" },
  { id: "community", label: "Community", needsAccounts: true },
];
// Reachable from the command palette and links, not the sidebar.
const CODE_ITEMS: Item[] = [
  { id: "code", label: "Code" },
  { id: "library", label: "Folders" },
  { id: "projects", label: "Local projects", desktopOnly: true },
  { id: "subscriptions", label: "Subscriptions" },
  { id: "friends", label: "Friends", needsAccounts: true },
  { id: "automations", label: "Automations", desktopOnly: true },
];

/** Sections this device can show (desktop-only ones need the desktop app), for Settings > Appearance. */
export const availableViews = (): ViewId[] => ["chat", ...[...CHAT_ITEMS, ...CODE_ITEMS].filter((i) => (!!desktop() || !i.desktopOnly) && (accountsEnabled || !i.needsAccounts)).map((i) => i.id as ViewId)];

/** Every place the command palette can jump to on this device, in sidebar order, minus sections hidden in Appearance. */
export function paletteSections(hidden: string[] = []): { id: View; label: string }[] {
  const isDesktop = !!desktop();
  const modes: { id: View; label: string }[] = [
    { id: "chat", label: "Chat" },
    { id: "cowork", label: "Cloud" },
    { id: "hub", label: "Orbit" },
  ];
  const items = [...CHAT_ITEMS, ...CODE_ITEMS]
    .filter((i) => (isDesktop || !i.desktopOnly) && (accountsEnabled || !i.needsAccounts))
    .map((i) => ({ id: i.id, label: i.label }));
  return [...modes, ...items].filter((i) => i.id === "chat" || !hidden.includes(i.id));
}

/** Chat (with Code inside), Cloud and Orbit. Plain words, no icons, in one segmented control. */
export function WorkspaceSwitch({ workspace, onChange, hidden = [] }: { workspace: Workspace; onChange: (w: Workspace) => void; hidden?: string[] }) {
  const current = workspace === "code" ? "chat" : workspace;
  const tabs = modeTabs(hidden);
  const at = tabs.findIndex((t) => t.id === current);
  // Which way the glass travels, so its front edge leads.
  const [last, setLast] = useState({ at, right: true });
  if (last.at !== at) setLast({ at, right: at > last.at });
  const side = (n: number) => `calc(2px + ${n} * (100% - 4px) / ${tabs.length})`;
  return (
    <div aria-label="Mode" role="group" className="relative isolate flex rounded-[10px] bg-foreground/[0.06] p-0.5">
      {at >= 0 && (
        <span
          aria-hidden
          data-dx={last.right ? "right" : "left"}
          className="glass-drop inset-y-0.5 bg-background shadow-sm ring-1 ring-foreground/10 dark:bg-foreground/15"
          style={{ left: side(at), right: side(tabs.length - 1 - at) }}
        />
      )}
      {tabs.map((t) => (
        <button
          key={t.id}
          aria-current={current === t.id ? "page" : undefined}
          onClick={() => onChange(t.id)}
          title={tabHint(t.id, t.key)}
          className="h-7 flex-1 rounded-lg text-[0.8125rem] text-foreground/75 glass-press hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.96] motion-reduce:active:scale-100 aria-[current=page]:font-medium aria-[current=page]:text-foreground"
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

const modeTabs = (hidden: string[]) =>
  [
    { id: "chat" as const, label: "Chat", key: "1" },
    { id: "cowork" as const, label: "Cloud", key: "2" },
    { id: "hub" as const, label: "Orbit", key: "3" },
  ].filter((t) => t.id !== "cowork" || !hidden.includes(t.id));

/**
 * On phones the three tabs also sit along the bottom edge, where a thumb reaches them, so switching between Chat,
 * Cloud and Agent doesn't need the menu. Hidden on wider screens (the sidebar has them) and on short screens such as a
 * phone held sideways or with the keyboard open, where every line of height goes to the conversation.
 */
export function PhoneTabs({ workspace, onChange, hidden = [] }: { workspace: Workspace; onChange: (w: Workspace) => void; hidden?: string[] }) {
  const current = workspace === "code" ? "chat" : workspace;
  return (
    <nav aria-label="Tabs" className="flex shrink-0 justify-around border-t bg-background md:hidden [@media(max-height:560px)]:hidden">
      {modeTabs(hidden).map((t) => (
        <button
          key={t.id}
          aria-current={current === t.id ? "page" : undefined}
          onClick={() => onChange(t.id)}
          title={tabHint(t.id, t.key)}
          className="min-h-12 flex-1 text-sm text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
        >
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
          className="rounded-md px-2.5 py-2 text-left text-sm hover:bg-accent aria-[current=page]:bg-accent"
        >
          {i.label}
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
    <div className="flex items-center gap-1 p-2">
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
        Settings
      </button>
    </div>
  );
}
