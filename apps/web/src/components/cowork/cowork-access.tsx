"use client";

import { ChevronDown, FolderOpen, Globe, Loader2, Monitor, Plug, Unplug } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useEffect, useRef, useState } from "react";
import { TwoStepGate } from "@/components/account/two-step-gate";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { hasExtension } from "@/lib/browser-ext";
import { desktop } from "@/lib/desktop";
import { connectHomePc, disconnectHomePc, findHomePc, useHomePc } from "@/lib/home-pc";
import { canReachPcs, type Device } from "@/lib/remote";
import { accountsEnabled, useUser } from "@/lib/supabase/client";

/** Top of Cowork: what the AI can reach right now, and how to give it more. Nothing is shared by default. */
export function CoworkAccess({ onOpenSettings, onOpenScreen }: { onOpenSettings: (section: "files" | "browser" | "account") => void; onOpenScreen: (deviceId: string) => void }) {
  const b = desktop();
  const [folders, setFolders] = useState<string[]>([]);
  const [ext] = useState(hasExtension);
  // The app only draws after it's in the browser, so this can be read right away.
  const [phone] = useState(() => matchMedia("(pointer: coarse) and (hover: none)").matches);
  const home = useHomePc();
  const homeScreen = !!home.client && home.tiers.includes("view") && home.tiers.includes("control");
  useEffect(() => {
    b?.files.grants().then(setFolders);
  }, [b]);

  // One slim line: what the agent can reach, each with one click to change it.
  const pill = "flex min-w-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground [&>svg]:size-3.5 [&>svg]:shrink-0";
  const dot = (on: boolean) => <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${on ? "bg-emerald-500" : "bg-muted-foreground/40"}`} />;
  return (
    <section aria-label="What the agent can use" className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
      <span className="text-xs font-medium text-muted-foreground">Can use</span>
      {b ? (
        <button type="button" className={pill} title={folders.join("\n") || "Share a folder so the agent can read and (with your OK) change files in it"} onClick={() => b.files.grant().then(setFolders)}>
          {dot(folders.length > 0)}
          <FolderOpen /> {folders.length ? `${folders.length} folder${folders.length > 1 ? "s" : ""}` : "Share a folder"}
        </button>
      ) : accountsEnabled ? (
        <span className={`${pill} hover:bg-transparent`}>
          <HomePcChip onSetup={() => onOpenSettings("account")} onOpenScreen={onOpenScreen} />
        </span>
      ) : (
        <a href="/download" className={pill}>
          {dot(false)}
          <FolderOpen /> Files need the desktop app
        </a>
      )}
      <button
        type="button"
        className={pill}
        title={b ? "Turn on Use this PC in the box below. You approve each session." : "Let the AI see and use your home PC"}
        onClick={() => (b ? document.querySelector<HTMLButtonElement>("[data-use-pc]")?.focus() : onOpenSettings("account"))}
      >
        {dot(!!homeScreen)}
        <Monitor /> {b ? "Screen" : homeScreen ? "Home PC screen" : "Screen: set up"}
      </button>
      {!(phone && !ext && !b) && (
        <button type="button" className={pill} title={ext ? "Click the MoonlightC icon in Chrome's toolbar and turn on Use the tab I'm on" : "Add the Chrome extension to let the agent use tabs you share"} onClick={() => !ext && onOpenSettings("browser")}>
          {dot(ext)}
          <Globe /> {ext ? "Browser tabs" : "Browser: add extension"}
        </button>
      )}
    </section>
  );
}

/** On a phone or another computer: connect to your home PC so the AI can work in its folders. */
function HomePcChip({ onSetup, onOpenScreen }: { onSetup: () => void; onOpenScreen: (deviceId: string) => void }) {
  const pc = useHomePc();
  const user = useUser();
  const [found, setFound] = useState<Device | null>();
  const [online, setOnline] = useState(true);
  // Reaching your PC needs this device signed in with your two-step code too (the server refuses otherwise).
  const [unlock, setUnlock] = useState(false);
  const connect = async (d: Device) => {
    if (!(await canReachPcs())) return setUnlock(true);
    connectHomePc(d);
  };
  useEffect(() => {
    if (user)
      findHomePc()
        .then((d) => {
          setFound(d ?? null);
          setOnline(!!d && Date.now() - Date.parse(d.last_seen) < 3 * 60_000);
        })
        .catch(() => setFound(null));
  }, [user]);
  if (user === null)
    return (
      <span className="text-muted-foreground">
        Your files:{" "}
        <a className="text-link underline underline-offset-4" href="/signin?next=/app">
          sign in
        </a>{" "}
        to work on your home PC
      </span>
    );
  if (found === undefined) return <Loader2 className="animate-spin" aria-label="Looking for your home PC" />;
  if (!found) return <span className="text-muted-foreground">Your files: pick a home PC in the desktop app (Settings &gt; Remote control)</span>;
  const linked = !!pc.client && pc.tiers.includes("files");
  if (!online && !pc.client) return <span className="text-muted-foreground">Home PC: {found.name} · Offline (turn it on and open MoonlightC to connect)</span>;
  // One menu for the home PC: connect the AI to it, or remote-control its screen.
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate">Home PC: {found.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{pc.connecting ? "Connecting…" : linked ? "Connected: the AI can use its files and models" : pc.client ? "Its AI models are ready" : "Not connected"}</span>
        {pc.error && !pc.connecting && (
          <span role="alert" className="block text-xs text-destructive">
            {pc.error}
          </span>
        )}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="xs" variant="outline" disabled={pc.connecting}>
            {linked ? "Connected" : "Connect"} <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {linked ? (
            <DropdownMenuItem onSelect={() => disconnectHomePc()}>
              <Unplug /> Disconnect
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => connect(found)}>
              <Plug /> Connect (AI uses its files and models)
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => onOpenScreen(found.id)}>
            <Monitor /> Remote control (see the screen)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={unlock} onOpenChange={setUnlock}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Unlock your home PC</DialogTitle>
            <DialogDescription>For safety, this device needs your two-step code before it can reach {found.name}.</DialogDescription>
          </DialogHeader>
          <TwoStepGate what="Your home PC" onSetup={onSetup} quick>
            <Unlocked
              onReady={() => {
                setUnlock(false);
                connectHomePc(found);
              }}
            />
          </TwoStepGate>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Unlocked({ onReady }: { onReady: () => void }) {
  const once = useRef(onReady);
  useEffect(() => once.current(), []);
  return null;
}
