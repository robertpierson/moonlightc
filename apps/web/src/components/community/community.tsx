"use client";

import { Friends } from "@/components/friends/friends";
import { Blocks, Download, Flag, LayoutGrid, Loader2, MoreHorizontal, Package, Palette, Plus, Search, SlidersHorizontal, MessageSquareQuote, SquareSlash, Trash2, TrendingUp, Undo2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AppPreview } from "@/components/customize/preview";
import { currentLook, setLook } from "@/components/customize/look";
import { Review } from "@/components/mods/mods-view";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { add, browse, countInstall, KINDS, mine, modFor, report, unshare, type Creation, type Kind } from "@/lib/community";
import type { InstalledMod } from "@/lib/mods";
import { getState } from "@/lib/store";
import { accountsEnabled, useUser } from "@/lib/supabase/client";
import { Maker } from "./maker";

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : String(e));
const one = (k: Kind) => KINDS.find((x) => x.id === k)!.one;

/** Community: things people made for MoonlightC. Add one in a click, or make and share your own. */
export function Community({ onSignIn }: { onSignIn: () => void }) {
  const user = useUser();
  const [kind, setKind] = useState<Kind>();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"popular" | "new">("popular");
  const [tab, setTab] = useState<"browse" | "yours" | "friends">("browse");
  const [items, setItems] = useState<Creation[]>();
  const [making, setMaking] = useState(false);
  const [review, setReview] = useState<{ mod: InstalledMod; c: Creation }>();

  const load = useCallback(async () => {
    if (tab === "friends") return;
    setItems(undefined);
    try {
      setItems(tab === "yours" ? await mine() : await browse({ kind, q, sort }));
    } catch (e) {
      err(e);
      setItems([]);
    }
  }, [tab, kind, q, sort]);
  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  if (!accountsEnabled) return <p className="p-6 text-sm text-muted-foreground">The community library needs accounts, which aren&apos;t set up on this server.</p>;

  const shown = (items ?? []).filter((c) => !kind || c.kind === kind);
  const addOne = async (c: Creation) => {
    try {
      if (c.kind === "mod") return setReview({ mod: await modFor(c), c });
      add(c);
      toast.success(`Added ${c.name}. ${({ theme: "Find it in Appearance under My themes.", mode: "Pick it from the mode menu in any chat.", command: `Type /${c.payload.kind === "command" ? c.payload.command.name : ""} in a message.`, setup: "Find it in Appearance under Ready-made setups.", mod: "" } as const)[c.kind]}`);
    } catch (e) {
      err(e);
    }
  };
  const card = (c: Creation, big?: boolean) => <Card key={c.id} c={c} big={big} own={c.author === user?.id} onAdd={() => void addOne(c)} onRemoved={load} onSignIn={onSignIn} signedIn={!!user} />;
  // The three most-added lead the page while browsing everything, GitHub-trending style.
  const top = tab === "browse" && !q && !kind && sort === "popular" ? shown.filter((c) => c.installs > 0).slice(0, 3) : [];
  const rest = shown.filter((c) => !top.includes(c));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-1">
            <h2 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Blocks className="size-6 text-primary" /> Community
            </h2>
            <p className="max-w-xl text-sm text-muted-foreground">Themes, modes, commands, setups and mods made by people using MoonlightC. Add one in a click, make your own, and see what your friends are up to.</p>
          </div>
          <Button onClick={() => setMaking(true)}>
            <Plus /> Make something
          </Button>
        </header>

        <div role="tablist" aria-label="Library" className="-mb-2 flex gap-1 border-b">
          {(["browse", "yours", "friends"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className="-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground aria-selected:border-primary aria-selected:text-foreground">
              {t === "browse" ? "Browse" : t === "yours" ? "Shared by you" : "Friends"}
            </button>
          ))}
        </div>

        {tab === "friends" ? (
          <Friends onSignIn={onSignIn} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
            <aside className="grid content-start gap-3">
              <div role="radiogroup" aria-label="Kind" className="grid gap-0.5">
                {[{ id: undefined, name: "All kinds", note: "All kinds" }, ...KINDS].map((k) => {
                  const Icon = KIND_ICON[k.id ?? "all"];
                  return (
                    <button key={k.name} role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)} className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted aria-checked:bg-muted aria-checked:font-medium">
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="flex-1">{k.name}</span>
                    </button>
                  );
                })}
              </div>
              <p className="hidden px-2.5 text-xs text-muted-foreground lg:block">{kind ? KINDS.find((k) => k.id === kind)!.note : "Everything people shared, newest ideas first or most added."}</p>
            </aside>

            <div className="grid content-start gap-4">
              {tab === "browse" && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-48 flex-1">
                    <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input aria-label="Search the library" placeholder="Search themes, modes, commands…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
                  </div>
                  <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-9 rounded-md border bg-background px-2 text-sm">
                    <option value="popular">Most added</option>
                    <option value="new">Newest</option>
                  </select>
                </div>
              )}

              {items === undefined ? (
                <Loader2 className="size-5 animate-spin" aria-label="Loading" />
              ) : shown.length ? (
                <>
                  {top.length > 0 && (
                    <section aria-labelledby="top-h" className="grid gap-2">
                      <h3 id="top-h" className="flex items-center gap-1.5 text-sm font-medium">
                        <TrendingUp className="size-4 text-primary" /> Most added
                      </h3>
                      <ul className="grid gap-3 md:grid-cols-3">{top.map((c) => card(c, true))}</ul>
                    </section>
                  )}
                  {rest.length > 0 && <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rest.map((c) => card(c))}</ul>}
                </>
              ) : (
                <div className="grid justify-items-start gap-2 rounded-xl border border-dashed p-6 text-sm">
                  <p>{tab === "yours" ? "You haven't shared anything yet." : q ? "Nothing matches that yet." : kind ? `No ${KINDS.find((k) => k.id === kind)!.name.toLowerCase()} shared yet. Make one and everyone can add it.` : "Nothing shared yet. Make a theme, mode or command and everyone can add it."}</p>
                  <Button size="sm" variant="outline" onClick={() => setMaking(true)}>
                    <Plus /> Make one
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {making && (
        <Maker
          initialKind={kind}
          onClose={() => setMaking(false)}
          onShared={() => {
            setMaking(false);
            setTab("yours");
            load();
          }}
          onSignIn={onSignIn}
        />
      )}
      {review && (
        <Review
          mod={review.mod}
          onClose={() => {
            // Counted only once it's really installed.
            if ((getState().mods ?? []).some((m) => m.source === review.mod.source)) countInstall(review.c.id);
            setReview(undefined);
          }}
        />
      )}
    </div>
  );
}

function Card({ c, own, big, onAdd, onRemoved, onSignIn, signedIn }: { c: Creation; own: boolean; big?: boolean; onAdd: () => void; onRemoved: () => void; onSignIn: () => void; signedIn: boolean }) {
  const p = c.payload;
  const look = p.kind === "theme" ? { ...currentLook(), ...p.look, wallpaper: undefined } : p.kind === "setup" ? p.distro.look : undefined;
  const tryIt = () => {
    const before = currentLook();
    setLook(p.kind === "theme" ? { theme: p.look.theme, overrides: p.look.overrides, radius: p.look.radius } : { ...p.kind === "setup" ? p.distro.look : {}, wallpaper: before.wallpaper });
    toast(`Trying ${c.name}.`, { action: { label: "Undo", onClick: () => setLook(before) }, duration: 10_000, icon: <Undo2 className="size-4" /> });
  };
  const [reporting, setReporting] = useState(false);
  const Icon = KIND_ICON[c.kind];
  return (
    <li className={`group flex flex-col gap-3 rounded-xl border bg-card p-3 transition-colors hover:border-foreground/25 ${big ? "md:p-4" : ""}`}>
      <ReportDialog name={c.name} id={c.id} open={reporting} onOpenChange={setReporting} />
      <div className="relative">
        {look ? (
          <AppPreview look={look} />
        ) : p.kind === "command" ? (
          <div className="grid aspect-[16/10] content-start gap-2 overflow-hidden rounded-lg bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
            <span className="text-sm text-muted-foreground">/{p.command.name}</span>
            <span className="line-clamp-5 text-zinc-400">{p.command.prompt}</span>
          </div>
        ) : p.kind === "mode" ? (
          <div className="grid aspect-[16/10] content-start gap-2 overflow-hidden rounded-lg border-l-4 border-primary bg-muted/50 p-3 text-xs">
            <span className="line-clamp-6 leading-relaxed text-muted-foreground">{p.mode.instructions}</span>
          </div>
        ) : (
          <div className="grid aspect-[16/10] content-start gap-1 overflow-hidden rounded-lg bg-muted/50 p-3 text-xs">
            {p.kind === "mod" && <span className="font-medium">Adds {[p.manifest.themes.length && `${p.manifest.themes.length} theme${p.manifest.themes.length > 1 ? "s" : ""}`, p.manifest.personas.length && `${p.manifest.personas.length} mode${p.manifest.personas.length > 1 ? "s" : ""}`, p.manifest.commands.length && `${p.manifest.commands.length} command${p.manifest.commands.length > 1 ? "s" : ""}`, p.manifest.tools.length && `${p.manifest.tools.length} AI tool${p.manifest.tools.length > 1 ? "s" : ""}`].filter(Boolean).join(", ") || "nothing yet"}</span>}
            <span className="line-clamp-5 text-muted-foreground">{c.description}</span>
          </div>
        )}
        <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-background/90 px-1.5 py-0.5 text-[0.7rem] font-medium shadow-sm backdrop-blur">
          <Icon className="size-3" /> {one(c.kind)}
        </span>
      </div>
      <div className="flex items-start gap-2.5">
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
          {(c.author_name || "?").charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`truncate font-semibold ${big ? "text-base" : ""}`}>{c.name}</p>
          <p className="flex items-center gap-2 truncate text-xs text-muted-foreground">
            <span className="truncate">{c.author_name}</span>
            {c.installs > 0 && (
              <span className="inline-flex shrink-0 items-center gap-0.5" title={`Added ${c.installs} time${c.installs === 1 ? "" : "s"}`}>
                <Download className="size-3" /> {c.installs}
              </span>
            )}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label={`More for ${c.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {own ? (
              <DropdownMenuItem onSelect={() => confirm(`Stop sharing ${c.name}? People who added it keep their copy.`) && unshare(c.id).then(() => (toast.success("No longer shared."), onRemoved()), err)}>
                <Trash2 /> Stop sharing
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => (signedIn ? setReporting(true) : onSignIn())}>
                <Flag /> Report
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {c.description && p.kind !== "mode" && p.kind !== "command" && look && <p className="line-clamp-2 text-sm text-muted-foreground">{c.description}</p>}
      <div className="mt-auto flex gap-2">
        <Button size="sm" className="flex-1" onClick={onAdd} aria-label={`Add ${c.name}`}>
          <Plus /> Add
        </Button>
        {look && (
          <Button size="sm" variant="outline" onClick={tryIt} aria-label={`Try ${c.name}`}>
            Try it
          </Button>
        )}
      </div>
    </li>
  );
}

const KIND_ICON = { all: LayoutGrid, theme: Palette, mode: MessageSquareQuote, command: SquareSlash, setup: SlidersHorizontal, mod: Package } as const;

/** Report a shared creation. A dialog on the page, not the browser's prompt() pop-up (which the desktop app doesn't have). */
function ReportDialog({ id, name, open, onOpenChange }: { id: string; name: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await report(id, why.trim());
      toast.success("Thanks. Your report was sent.");
      setWhy("");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send the report.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report {name}?</DialogTitle>
          <DialogDescription>Three reports hide it until someone reviews it.</DialogDescription>
        </DialogHeader>
        <Textarea aria-label="What's wrong with it?" placeholder="What's wrong with it? For example, it's offensive or doesn't work." value={why} onChange={(e) => setWhy(e.target.value)} maxLength={500} />
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={send} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Send report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
