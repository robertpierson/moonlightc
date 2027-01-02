"use client";

import { startTour } from "@/components/chat/tour";
import { showIntrosAgain } from "@/components/chat/section-intro";
import { Brain, MonitorSmartphone, Download, FolderOpen, KeyRound, Palette, Puzzle, Shield, SlidersHorizontal, Trash2, Upload, UserRound, X } from "lucide-react";
import { SaveBar } from "./save-bar";
import { beginEditing, endEditing, emptyAllTrash } from "@/lib/store";
import { RemoteSettings } from "@/components/remote/remote-settings";
import { StorageSettings } from "@/components/remote/storage-settings";
import dynamic from "next/dynamic";
import { PanelLoading } from "@/components/panel-loading";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getProvider } from "@moonc/core";
import { ModelPicker } from "@/components/chat/model-picker";
import { KeysPanel } from "@/components/chat/keys-dialog";
import { ModesManager } from "@/components/chat/modes";
import { ClaudePlugins } from "./claude-plugins";
import { CommandsSettings } from "./commands";
import { UsageDashboard, UsagePanel } from "./usage";
import { ConfirmWipe } from "./confirm-wipe";
import type { DesktopUpdate } from "@/lib/desktop";
import { suggestPicks, type Goal } from "@/lib/auto-survey";
import { MemoryManager } from "@/components/library/library";
import { AccountPanel } from "@/components/account/account";
import { accountsEnabled, supabase, useUser } from "@/lib/supabase/client";
import { TwoStepGate } from "@/components/account/two-step-gate";
import { Avatar } from "./avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { TASKS } from "@/lib/auto-model";
import { useExtension } from "@/lib/browser-ext";
import { desktop } from "@/lib/desktop";
import { findModel, getState, resetState, update, updateNow, useStore } from "@/lib/store";
import { bringIn } from "@/lib/find-exports";
import { importChats } from "@/lib/import-chats";
import { WHATS_NEW } from "@/lib/whats-new";
import { sharedLinks, shareUrl, unshare, type SharedLink } from "@/lib/share";
import type { ViewId } from "@/lib/customize";

const Connections = dynamic(() => import("@/components/connections/connections").then((m) => m.Connections), { loading: () => <PanelLoading /> });
const Customize = dynamic(() => import("@/components/customize/customize").then((m) => m.Customize), { loading: () => <PanelLoading /> });
const ModsView = dynamic(() => import("@/components/mods/mods-view").then((m) => m.ModsView), { loading: () => <PanelLoading /> });
const About = dynamic(() => import("@/components/settings/about").then((m) => m.About), { loading: () => <PanelLoading /> });
const LocalModels = dynamic(() => import("@/components/desktop/local-models").then((m) => m.LocalModels), { loading: () => <PanelLoading /> });

export type SettingsSection = "profile" | "account" | "general" | "usage" | "memory" | "models" | "auto" | "modes" | "commands" | "connectors" | "plugins" | "files" | "remote" | "storage" | "browser" | "local" | "appearance" | "privacy" | "new" | "about" | "staff";

// Sections with inNav: false open from a link inside another page (Memory from General), not the list.
const SECTIONS: { id: SettingsSection; label: string; desktopOnly?: boolean; webOnly?: boolean; needsAccounts?: boolean; adminOnly?: boolean; inNav?: false }[] = [
  { id: "profile", label: "Profile" },
  { id: "account", label: "Account", needsAccounts: true },
  { id: "general", label: "General" },
  { id: "models", label: "Models & usage" },
  { id: "usage", label: "Usage", inNav: false },
  { id: "memory", label: "Memory" },
  { id: "auto", label: "Auto model" },
  { id: "modes", label: "Modes" },
  { id: "commands", label: "Commands" },
  { id: "connectors", label: "Connectors" },
  { id: "plugins", label: "Plugins & mods" },
  { id: "files", label: "Files", desktopOnly: true, inNav: false },
  { id: "remote", label: "Remote control", desktopOnly: true, needsAccounts: true },
  { id: "storage", label: "PC storage", desktopOnly: true, needsAccounts: true },
  { id: "browser", label: "Chrome extension", webOnly: true },
  { id: "local", label: "Local models", desktopOnly: true },
  { id: "appearance", label: "Appearance" },
  { id: "privacy", label: "Privacy & data" },
  { id: "new", label: "What's new", inNav: false },
  { id: "about", label: "About" },
  { id: "staff", label: "Staff", needsAccounts: true, adminOnly: true, inNav: false },
];

/** The list on the left: pages that belong together share a tab. A tab with one page here is named after that page. */
const GROUPS: { label: string; icon: React.ReactNode; has: SettingsSection[] }[] = [
  { label: "Account", icon: <UserRound />, has: ["profile", "account", "staff"] },
  { label: "General", icon: <SlidersHorizontal />, has: ["general", "new", "about"] },
  { label: "Models", icon: <KeyRound />, has: ["models", "auto", "local", "usage"] },
  { label: "Memory", icon: <Brain />, has: ["memory", "modes", "commands"] },
  { label: "Add-ons", icon: <Puzzle />, has: ["connectors", "plugins", "browser"] },
  { label: "Your PC", icon: <MonitorSmartphone />, has: ["remote", "storage", "files"] },
  { label: "Appearance", icon: <Palette />, has: ["appearance"] },
  { label: "Privacy & data", icon: <Shield />, has: ["privacy"] },
];

export function Settings({ section, onSection, availableViews, onClose, onChat }: { section: SettingsSection; onSection: (s: SettingsSection) => void; availableViews: ViewId[]; onClose: () => void; onChat: () => void }) {
  const isDesktop = !!desktop();
  // Staff tools show only for admins (the database checks again on every request).
  const user = useUser();
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (!user) return;
    supabase()
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => setAdmin(!!data?.is_admin));
  }, [user]);
  const sections = SECTIONS.filter((s) => (isDesktop ? !s.webOnly : !s.desktopOnly) && (accountsEnabled || !s.needsAccounts) && (admin || !s.adminOnly));
  const groups = GROUPS.map((g) => {
    const pages = g.has.flatMap((id) => sections.filter((s) => s.id === id && (s.inNav !== false || id === section)));
    return { ...g, pages, label: pages.length === 1 ? pages[0].label : g.label };
  }).filter((g) => g.pages.length);
  const open = groups.find((g) => g.pages.some((p) => p.id === section));
  // On phones the sections are one scrolling row; keep the open one in view (it can start off-screen, like Models).
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    navRef.current?.querySelector("[aria-current=page]")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [section]);
  // Edits made here wait for Save (or Reset) in the bar at the bottom.
  useEffect(() => {
    beginEditing();
    return endEditing;
  }, []);
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <nav ref={navRef} aria-label="Settings" className="flex shrink-0 gap-1 overflow-x-auto border-b p-2 [scrollbar-width:none] md:w-56 md:flex-col md:overflow-visible md:border-r md:border-b-0">
        <div className="hidden items-center justify-between px-2 pb-2 md:flex">
          <h1 className="text-lg font-semibold">Settings</h1>
          <Button variant="ghost" size="icon" aria-label="Close settings" onClick={onClose}>
            <X />
          </Button>
        </div>
        {groups.map((g) => (
          <button
            key={g.has[0]}
            aria-current={g === open ? "page" : undefined}
            onClick={() => g !== open && onSection(g.pages[0].id)}
            className="flex shrink-0 items-center gap-2 rounded-md px-2.5 py-2 text-sm whitespace-nowrap hover:bg-accent aria-[current=page]:bg-accent [&_svg]:size-4"
          >
            {g.icon} {g.label}
          </button>
        ))}
        <AppVersion />
      </nav>
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {open && open.pages.length > 1 && (
          <nav aria-label={`${open.label} pages`} className="mx-auto flex w-full max-w-2xl shrink-0 gap-1 overflow-x-auto px-4 pt-4 [scrollbar-width:none]">
            {open.pages.map((p) => (
              <button
                key={p.id}
                aria-current={section === p.id ? "page" : undefined}
                onClick={() => onSection(p.id)}
                className="shrink-0 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:text-foreground"
              >
                {p.label}
              </button>
            ))}
          </nav>
        )}
        {section === "profile" && <Profile onSection={onSection} onClose={onClose} />}
        {section === "account" && (
          <Page title="Account" description="Sign-in methods, two-step sign-in and your account data.">
            <AccountPanel />
            {admin && (
              <Button variant="outline" className="justify-self-start" onClick={() => onSection("staff")}>
                Staff panel
              </Button>
            )}
          </Page>
        )}
        {section === "general" && <General onSection={onSection} />}
        {section === "usage" && (
          <Page title="Usage" description="How much you've used each model, what it's likely cost, and live limits where providers share them.">
            <UsagePanel />
          </Page>
        )}
        {section === "memory" && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto grid max-w-2xl px-4 py-6">
              <MemoryManager />
            </div>
          </div>
        )}
        {section === "models" && (
          <Page title="Models & usage" description="What you've used, your limits and your keys.">
            <UsageDashboard />
            <KeysPanel />
            <details className="group rounded-xl border p-4">
              <summary className="cursor-pointer font-medium">Usage by day and by model</summary>
              <div className="mt-4">
                <UsagePanel />
              </div>
            </details>
          </Page>
        )}
        {section === "auto" && <AutoModel onAddKey={() => onSection("models")} />}
        {section === "modes" && (
          <Page title="Modes" description="A mode sets the AI's instructions and creativity. Pick one with the + in the message box.">
            <ModesManager />
          </Page>
        )}
        {section === "commands" && <CommandsSettings />}
        {section === "connectors" && <Connections />}
        {section === "plugins" && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ClaudePlugins />
            <ModsView />
          </div>
        )}
        {section === "files" && <Files />}
        {section === "remote" && (
          <Page title="Remote control" description="Use this PC from your phone or another computer.">
            <RemoteSettings onSetup={() => onSection("account")} />
          </Page>
        )}
        {section === "storage" && (
          <Page title="PC storage" description="Keep files from your other devices in one folder on this PC.">
            <StorageSettings onSetup={() => onSection("account")} />
          </Page>
        )}
        {section === "browser" && <BrowserExtension />}
        {section === "local" && <LocalModels onChat={onChat} />}
        {section === "appearance" && <Customize availableViews={availableViews} />}
        {section === "privacy" && <Privacy />}
        {section === "new" && <WhatsNew />}
        {section === "about" && <About onWhatsNew={() => onSection("new")} />}
        {section === "staff" && admin && (
          <TwoStepGate what="The staff panel" onSetup={() => onSection("account")}>
            <div className="grid justify-items-start gap-3 rounded-xl border p-4 text-sm">
              <p>Sign-ups, who&apos;s using Stjarna right now, every person and their recent activity, errors to troubleshoot, downloads and retention. No one else can open it.</p>
              <Button asChild>
                <a href="/admin">Open staff panel</a>
              </Button>
            </div>
          </TwoStepGate>
        )}
        <SaveBar />
      </div>
    </div>
  );
}

/** Recent changes, newest first. */
function WhatsNew() {
  return (
    <Page title="What's new" description="Recent changes to Stjarna.">
      <div className="grid gap-6">
        {WHATS_NEW.map((r) => (
          <section key={r.version} aria-label={`Version ${r.version}`} className="grid gap-2">
            <h3 className="font-medium">
              {r.version} <span className="text-sm font-normal text-muted-foreground">· {r.date}</span>
            </h3>
            <ul className="grid list-disc gap-1 pl-5 text-sm">
              {r.items.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  );
}

function Page({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-2xl gap-6 px-4 py-6">
        <header className="grid gap-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </header>
        {children}
      </div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 last:border-b-0">
      {/* Grows to fill the row, so its control stays beside it on wide screens and drops below only when there isn't room. */}
      <div className="grid min-w-0 flex-1 basis-64 gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** Shrinks a picture to a 128px square so it stays small on the device. */
function squareAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const side = Math.min(img.width, img.height);
      c.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => reject(new Error("That file isn't a picture Stjarna can read."));
    img.src = URL.createObjectURL(file);
  });
}


function Profile({ onSection, onClose }: { onSection: (s: SettingsSection) => void; onClose: () => void }) {
  const profile = useStore((s) => s.profile) ?? {};
  const set = (p: Partial<NonNullable<typeof profile>>) => update((s) => ({ ...s, profile: { ...s.profile, ...p } }));
  return (
    <Page title="Profile" description="How Stjarna greets you. The AI also knows your name. Stored on this device.">
      <div className="grid gap-4">
        <Row label="Picture">
          <div className="flex items-center gap-2">
            <Avatar size="size-12" />
            <Button variant="outline" size="sm" asChild>
              <label>
                <Upload /> Choose picture
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    // Clear it so the same picture can be picked again after Remove.
                    e.target.value = "";
                    if (!f) return;
                    try {
                      set({ avatar: await squareAvatar(f) });
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : String(err));
                    }
                  }}
                />
              </label>
            </Button>
            {profile.avatar && (
              <Button variant="ghost" size="sm" onClick={() => set({ avatar: undefined })}>
                Remove
              </Button>
            )}
          </div>
        </Row>
        <Row label="Tour" hint="Two minutes, one step at a time, in the real app.">
          <Button variant="outline" size="sm" onClick={() => (startTour(), onClose())}>
            Take the tour
          </Button>
        </Row>
        <Row label="Tab notes" hint="The short note on what Chat, Cloud and Orbit are for, at the top of each the first time.">
          <Button variant="outline" size="sm" onClick={() => (showIntrosAgain(), toast.success("The notes show again on each tab."))}>
            Show them again
          </Button>
        </Row>
        <Row label="Your name">
          <input
            aria-label="Your name"
            maxLength={60}
            value={profile.name ?? ""}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="What should Stjarna call you?"
            className="h-9 w-64 rounded-lg border bg-transparent px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
          />
        </Row>
        <Row label="Theme" hint="Pick a theme, edit its colors, and save your own in Appearance.">
          <Button variant="outline" size="sm" onClick={() => onSection("appearance")}>
            Open Appearance
          </Button>
        </Row>
      </div>
    </Page>
  );
}

function General({ onSection }: { onSection: (s: SettingsSection) => void }) {
  const notifyDone = useStore((s) => s.notifyDone);
  const memory = useStore((s) => !!s.memory?.enabled);
  const [openAtLogin, setOpenAtLogin] = useState<boolean>();
  const [keepRunning, setKeepRunning] = useState<boolean>();
  const [stayAwake, setStayAwake] = useState<boolean>();
  useEffect(() => {
    desktop()?.settings.get().then((s) => {
      setOpenAtLogin(s.openAtLogin);
      setKeepRunning(s.keepRunning);
      setStayAwake(s.stayAwake);
    });
  }, []);
  return (
    <Page title="General">
      <div className="grid gap-4">
        {typeof Notification !== "undefined" && (
          <Row label="Tell me when a reply finishes" hint="A notification when the AI finishes while you're in another tab or app.">
            <Switch
              aria-label="Tell me when a reply finishes"
              checked={!!notifyDone}
              onCheckedChange={async (v) => {
                if (v && Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") return toast.error("Allow notifications for Stjarna in your browser first.");
                updateNow((s) => ({ ...s, notifyDone: v }));
              }}
            />
          </Row>
        )}
        <Row label="Memory" hint="Let the AI remember facts you tell it, across chats.">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => onSection("memory")}>
              See what it remembers
            </Button>
            <Switch aria-label="Memory" checked={memory} onCheckedChange={(v) => update((s) => ({ ...s, memory: { enabled: v, items: s.memory?.items ?? [] } }))} />
          </div>
        </Row>
        <AppUpdates />
        <ExtensionFolder />
        {keepRunning !== undefined && (
          <Row label="Always on" hint="The X won't close it, and it comes back if something ends it.">
            <Switch
              aria-label="Always on"
              checked={keepRunning}
              onCheckedChange={(v) => {
                setKeepRunning(v);
                desktop()?.settings.setKeepRunning(v);
              }}
            />
          </Row>
        )}
        {stayAwake !== undefined && (
          <Row label="Keep this PC awake" hint="Windows won't sleep while Stjarna is open. The screen can still turn off.">
            <Switch
              aria-label="Keep this PC awake"
              checked={stayAwake}
              onCheckedChange={(v) => {
                setStayAwake(v);
                desktop()?.settings.setStayAwake(v);
              }}
            />
          </Row>
        )}
        {openAtLogin !== undefined && (
          <Row label="Start when I sign in to this computer">
            <Switch
              aria-label="Start when I sign in to this computer"
              checked={openAtLogin}
              onCheckedChange={(v) => {
                setOpenAtLogin(v);
                desktop()?.settings.setOpenAtLogin(v);
              }}
            />
          </Row>
        )}
      </div>
    </Page>
  );
}

function AutoModel({ onAddKey }: { onAddKey: () => void }) {
  const picks = useStore((s) => s.autoPicks) ?? {};
  const hasModels = useStore((s) => s.connections.some((c) => c.models.length > 0));
  return (
    <Page
      title="Auto model"
      description="Choose a model for each kind of task. Then pick “Auto” in the model menu and Stjarna sends each message to the right one."
    >
      {!hasModels ? (
        <div className="grid justify-items-start gap-3 rounded-xl border p-4 text-sm">
          Connect a provider first, then come back to assign models.
          <Button onClick={onAddKey}>Add an API key</Button>
        </div>
      ) : (
        <div className="grid gap-4">
          <AutoSurvey />
          {TASKS.map((t) => {
            const pick = picks[t.id];
            return (
              <Row key={t.id} label={t.name} hint={t.hint}>
                <div className="flex items-center gap-1">
                  <ModelPicker plain label={`Model for ${t.name}`} value={findModel(pick) ? pick : undefined} onChange={(r) => update((s) => ({ ...s, autoPicks: { ...s.autoPicks, [t.id]: r } }))} />
                  {pick && (
                    <Button variant="ghost" size="icon" aria-label={`Clear ${t.name} model`} onClick={() => update((s) => ({ ...s, autoPicks: { ...s.autoPicks, [t.id]: undefined } }))}>
                      <X />
                    </Button>
                  )}
                </div>
              </Row>
            );
          })}
          <p className="text-sm text-muted-foreground">{picks.everyday ? "Auto is ready: choose “Auto” at the top of the model menu." : "Set an Everyday model to turn on Auto."}</p>
        </div>
      )}
    </Page>
  );
}

/** Desktop only: the Chrome extension's folder, which this app keeps up to date (Chrome can't for one loaded this way). */
function ExtensionFolder() {
  const ext = desktop()?.extension;
  if (!ext) return null;
  return (
    <Row label="Chrome extension" hint="In Chrome, open chrome://extensions, turn on Developer mode, press Load unpacked and pick this folder. After that it updates by itself.">
      <Button size="sm" variant="outline" onClick={() => void ext.open()}>
        Open its folder
      </Button>
    </Row>
  );
}

/** Which Stjarna this is, at the bottom of the Settings list (in the desktop app, its version). */
function AppVersion() {
  const v = desktop()?.version;
  return (
    <p className="mt-auto hidden px-2.5 pt-4 text-xs text-muted-foreground md:block" data-testid="app-version">
      {v ? `Stjarna ${v} for ${desktop()?.platform === "darwin" ? "Mac" : desktop()?.platform === "win32" ? "Windows" : "Linux"}` : "Stjarna on the web"}
    </p>
  );
}

/** Desktop only: check for a new Stjarna now, and restart into it once it's downloaded. */
function AppUpdates() {
  const u = desktop()?.update;
  const [st, setSt] = useState<DesktopUpdate>();
  useEffect(() => {
    if (!u) return;
    void u.status().then(setSt);
    return u.onStatus(setSt);
  }, [u]);
  if (!u) return null;
  const text =
    st?.status === "checking" ? "Checking…" : st?.status === "downloading" ? `Downloading ${st.version}…` : st?.status === "ready" ? `${st.version} is ready.` : st?.status === "error" ? `Couldn't update: ${st.error}` : st?.latest ? "You have the newest version." : "Updates download by themselves.";
  return (
    <Row label="Updates" hint={text}>
      {st?.status === "ready" ? (
        <Button size="sm" onClick={() => void u.install()}>
          Restart to update
        </Button>
      ) : (
        <Button size="sm" variant="outline" disabled={st?.status === "checking" || st?.status === "downloading"} onClick={() => void u.check().then(setSt)}>
          Check for updates
        </Button>
      )}
    </Row>
  );
}

/** Two questions, then Auto's picks fill in from your connected models. You can still change any of them. */
function AutoSurvey() {
  const connections = useStore((s) => s.connections);
  const [goal, setGoal] = useState<Goal>("balanced");
  const [code, setCode] = useState(true);
  const fill = () => {
    const models = connections.filter((c) => !getProvider(c.providerId).media).flatMap((c) => c.models.map((m) => ({ id: m.id, name: m.name, connectionId: c.id, local: getProvider(c.providerId).local })));
    update((s) => ({ ...s, autoPicks: suggestPicks(models, goal, code) }));
    toast.success("Auto's models are set. Change any of them below.");
  };
  return (
    <section aria-label="Set up Auto for me" className="grid gap-3 rounded-xl border p-4 text-sm">
      <p className="font-medium">Set it up for me</p>
      <div role="radiogroup" aria-label="What matters most" className="flex flex-wrap gap-2">
        {([["quality", "Best answers"], ["balanced", "Balanced"], ["cheap", "Lowest cost"]] as const).map(([id, label]) => (
          <Button key={id} role="radio" aria-checked={goal === id} size="sm" variant={goal === id ? "secondary" : "outline"} onClick={() => setGoal(id)}>
            {label}
          </Button>
        ))}
      </div>
      <label className="flex items-center gap-2">
        <Switch checked={code} onCheckedChange={setCode} aria-label="I write code" /> I write code
      </label>
      <Button className="justify-self-start" onClick={fill}>
        Pick my models
      </Button>
    </section>
  );
}

function BrowserExtension() {
  const version = useExtension();
  return (
    <Page title="Chrome extension" description="Chat beside any page. The AI touches a tab only while Use the tab I'm on is on.">
      {version ? (
        <p role="status" className="rounded-lg bg-primary/10 p-3 text-sm">
          The extension is installed (version {version}). Click the Stjarna icon in the toolbar to open the chat beside a page, then turn on <strong>Use the tab I&apos;m on</strong>.
        </p>
      ) : (
        <ol className="grid list-decimal gap-2 pl-5 text-sm">
          <li>
            <a className="text-link underline underline-offset-4" href="/downloads/stjarna-chrome-extension.zip" download>
              Download the extension
            </a>{" "}
            and unzip it (right-click the file, then <strong>Extract all</strong>).
          </li>
          <li>
            In Chrome or Edge, type <code className="rounded bg-muted px-1">chrome://extensions</code> in the address bar and press Enter.
          </li>
          <li>
            Turn on <strong>Developer mode</strong> (top right).
          </li>
          <li>
            Click <strong>Load unpacked</strong> and pick the <strong>stjarna-chrome-extension</strong> folder you unzipped (the one with manifest.json in it).
          </li>
          <li>Come back here and reload this page.</li>
        </ol>
      )}
      <div className="grid gap-1 text-sm text-muted-foreground">
        <p>How it keeps you safe:</p>
        <ul className="list-disc pl-5">
          <li>The AI sees only the tab you&apos;re on when you turn it on or send a message. A banner on every shared tab has a Stop button.</li>
          <li>Buying, sending, deleting or submitting waits for your own click on the page.</li>
          <li>Sharing ends after 15 idle minutes. Alt+Shift+M stops every tab at once.</li>
          <li>Every action is listed under Activity in the side panel.</li>
        </ul>
      </div>
    </Page>
  );
}

function Files() {
  const [grants, setGrants] = useState<string[]>([]);
  const [log, setLog] = useState<{ at: string; action: string; path: string }[]>([]);
  useEffect(() => {
    const b = desktop()!;
    b.files.grants().then(setGrants);
    b.files.audit().then(setLog);
  }, []);
  return (
    <Page title="Files" description="Folders the AI can read. It asks before it changes a file.">
      <div className="grid gap-3">
        {grants.length === 0 ? (
          <p className="text-sm text-muted-foreground">No folders shared yet.</p>
        ) : (
          <ul className="divide-y rounded-lg border" aria-label="Shared folders">
            {grants.map((g) => (
              <li key={g} className="flex items-center gap-2 p-2 pl-3 text-sm">
                <FolderOpen className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{g}</span>
                <Button variant="ghost" size="sm" onClick={() => desktop()!.files.revoke(g).then(setGrants)}>
                  Stop sharing
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button className="justify-self-start" onClick={() => desktop()!.files.grant().then(setGrants)}>
          <FolderOpen /> Share a folder
        </Button>
      </div>
      {log.length > 0 && (
        <section aria-label="Recent file activity" className="grid gap-2">
          <h3 className="text-sm font-medium">Recent activity</h3>
          <ul className="grid gap-1 text-xs text-muted-foreground">
            {log.slice(0, 30).map((e, i) => (
              <li key={i} className="truncate">
                {new Date(e.at).toLocaleString()}: {e.action} {e.path}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}

const SECRET_FIELDS = new Set(["apiKey", "key", "token", "accessToken", "access_token", "refresh_token", "tokens", "xToken"]);

/** Chats you shared as links (chat menu > Share link): copy or stop sharing each one. */
function SharedLinks() {
  const user = useUser();
  const [links, setLinks] = useState<SharedLink[]>();
  useEffect(() => {
    if (user) sharedLinks().then(setLinks).catch(() => setLinks([]));
  }, [user]);
  if (!user || !links?.length) return null;
  return (
    <div className="grid gap-2 rounded-xl border p-4">
      <span className="font-medium">Shared links</span>
      <span className="text-sm text-muted-foreground">Anyone with one of these links can read that chat. Stop sharing to turn a link off.</span>
      <ul className="grid gap-1 text-sm">
        {links.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 truncate">{l.title}</span>
            <span className="text-muted-foreground">{new Date(l.created_at).toLocaleDateString()}</span>
            <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(shareUrl(l.id)).then(() => toast.success("Link copied."), () => toast.error(`Couldn't copy. The link is ${shareUrl(l.id)}`))}>
              Copy link
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await unshare(l.id);
                setLinks((v) => v?.filter((x) => x.id !== l.id));
                toast.success("Stopped sharing.");
              }}
            >
              Stop sharing
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Privacy() {
  const [confirm, setConfirm] = useState(false);
  const inTrash = useStore((s) => (s.trash?.length ?? 0) + (s.codeTrash?.length ?? 0));
  const exportData = () => {
    const json = JSON.stringify(getState(), (k, v) => (SECRET_FIELDS.has(k) ? undefined : v), 2);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    a.download = `stjarna-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success("Exported your chats and settings.");
  };
  const wipe = async () => {
    resetState();
    localStorage.removeItem("moonc:tokens");
    for (const db of ["moonc-gallery", "moonc-code", "moonc-backdrop"]) indexedDB.deleteDatabase(db);
    location.reload();
  };
  const [looking, setLooking] = useState(false);
  const importFile = async (file: File) => {
    try {
      toast.success(await importChats([file]));
    } catch (err) {
      toast.error(err instanceof Error && !(err instanceof SyntaxError) ? err.message : "That file isn't a ChatGPT or Claude export.");
    }
  };
  const findOnPc = async () => {
    setLooking(true);
    try {
      const found = await desktop()!.exports!.find();
      if (found.length) await bringIn(found);
      else toast("No export in Downloads, Desktop or Documents yet.", { description: "In ChatGPT or Claude, open Settings, Data controls, Export data. They email you a .zip. Download it, then press this again." });
    } finally {
      setLooking(false);
    }
  };
  return (
    <Page title="Privacy & data" description="Everything is stored on this device, and syncs when you're signed in (keys encrypted). Messages go only to the AI companies you choose.">
      <div className="grid gap-4">
        <Row label="Export your data" hint="Chats, modes, projects, memory and settings as a JSON file. Keys and sign-in tokens are left out.">
          <Button variant="outline" onClick={exportData}>
            <Download /> Export
          </Button>
        </Row>
        <Row label="Import chats" hint="From ChatGPT, Claude or another device. It's read on this device.">
          {desktop()?.exports && (
            <Button variant="outline" disabled={looking} onClick={findOnPc}>
              {looking ? "Looking" : "Find on this PC"}
            </Button>
          )}
          <Button variant="outline" asChild>
            <label>
              <Upload /> Import
              <input
                type="file"
                accept=".zip,.json,application/zip,application/json"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  await importFile(f);
                }}
              />
            </label>
          </Button>
        </Row>
        <SharedLinks />
        <Row label="Empty all Trash" hint={inTrash ? `Deletes the ${inTrash} item${inTrash === 1 ? "" : "s"} in the Chat, Cloud and Code Trash for good.` : "The Chat, Agent and Code Trash are empty."}>
          <Button
            variant="outline"
            disabled={!inTrash}
            onClick={() => {
              if (!window.confirm(`Delete ${inTrash} item${inTrash === 1 ? "" : "s"} in Trash for good? This can't be undone.`)) return;
              emptyAllTrash();
              toast.success("Trash emptied.");
            }}
          >
            <Trash2 /> Empty all Trash
          </Button>
        </Row>
        <Row label="Delete everything on this device" hint="Removes all chats, keys, connections, pictures and code projects stored here. This can't be undone.">
          <Button variant="destructive" onClick={() => setConfirm(true)}>
            <Trash2 /> Delete all data
          </Button>
        </Row>
      </div>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete everything on this device?</DialogTitle>
            <DialogDescription>All chats, API keys, connections, Studio pictures and Code projects stored here will be gone for good. Export first if you want a copy.</DialogDescription>
          </DialogHeader>
          <ConfirmWipe onConfirmed={wipe} onCancel={() => setConfirm(false)} />
        </DialogContent>
      </Dialog>
    </Page>
  );
}
