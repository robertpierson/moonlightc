"use client";

import { ProviderMark } from "@/components/ui/provider-mark";
import { Check, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Gift, RefreshCw, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { featuredModels, getProvider } from "@moonc/core";
import { DISTROS } from "@/lib/customize";
import { AUTO, isAuto } from "@/lib/auto-model";
import { FREE, freePool, inFree, isFree } from "@/lib/free-models";
import { findModel, update, useStore, type ModelRef } from "@/lib/store";
import { keepKeyboardDown } from "@/lib/touch";
import { desktop } from "@/lib/desktop";
import { syncOllamaConnection } from "@/lib/ollama";
import { ENGINE_CONN, engineDownload, syncEngineConnection } from "@/lib/engine";
import { formatSize, parseOllamaName, sameModel } from "@/lib/ollama-name";

const refKey = (r: ModelRef) => `${r.connectionId}:${r.modelId}`;

function price(p?: { input: number; output: number }) {
  if (!p) return null;
  if (p.input === 0 && p.output === 0) return "free";
  return `$${p.input.toFixed(2)} / $${p.output.toFixed(2)} per 1M`;
}

/** `auto`: offers Auto even when `plain`. `plain`: no Auto entry and doesn't change the default model (for choosing models inside Settings). */
export function ModelPicker({ value, onChange, plain, auto, label = "Choose model", compact, id }: { value?: ModelRef; onChange: (r: ModelRef) => void; plain?: boolean; auto?: boolean; label?: string; compact?: boolean; id?: string }) {
  const allConnections = useStore((s) => s.connections);
  const onlyLocal = useStore((s) => [...DISTROS, ...(s.customDistros ?? [])].find((d) => d.id === s.distroId)?.onlyLocal ?? false);
  const connections = onlyLocal ? allConnections.filter((c) => getProvider(c.providerId).local) : allConnections;
  const favorites = useStore((s) => s.favorites);
  const [open, setOpen] = useState(false);
  const notes = useStore((s) => s.modelNotes) ?? {};
  // Each company shows its main models; "Show all" (or searching) lists everything.
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  // Pick a company first (Gemini, Claude, ChatGPT…), then one of its models.
  const [provider, setProvider] = useState<string>();
  const conns = connections.filter((c) => c.models.length);
  const top = (c: (typeof conns)[number]) => {
    // Models on your own computers are all yours: show every one, not a short list.
    if (getProvider(c.providerId).local || c.providerId === "home-pc") return c.models;
    const f = featuredModels(c.providerId, c.models);
    const base = f.length ? f : c.models.slice(0, 3);
    const cur = value?.connectionId === c.id ? c.models.find((m) => m.id === value.modelId) : undefined;
    return cur && !base.includes(cur) ? [...base, cur] : base;
  };
  const browsing = conns.find((c) => c.id === provider);
  const autoReady = useStore((s) => !!findModel(s.autoPicks?.everyday));
  const freeCount = useStore((s) => (freePool(s.connections, s.freePicks).length ? s.connections.filter(inFree).length : 0));
  const freePicked = useStore((s) => (s.freePicks ? freePool(s.connections, s.freePicks).length : 0));
  const current = isFree(value) ? { name: "Free" } : isAuto(value) ? { name: "Auto" } : value && connections.find((c) => c.id === value.connectionId)?.models.find((m) => m.id === value.modelId);

  // Desktop: any Ollama or Hugging Face model by name, installed or not.
  const onPc = !!desktop();
  const localConns = allConnections.filter((c) => c.providerId === "ollama" || c.id === ENGINE_CONN);
  const raw = search.trim().replace(/^https?:\/\/(www\.)?huggingface\.co\//i, "hf.co/");
  const typed = onPc ? parseOllamaName(raw) : undefined;
  const installed = typed && localConns.flatMap((c) => c.models).find((m) => sameModel(m.id, typed.name) || sameModel(m.name.replace(/ \(from Ollama\)$/, ""), typed.name));
  const [size, setSize] = useState<{ q: string; name?: string; found: boolean; size?: number }>();
  useEffect(() => {
    if (!typed || installed) return;
    const q = raw;
    const t = setTimeout(() => {
      const b = desktop();
      (b?.engine ? b.engine.size(q).then((r) => ({ q, name: r.name, found: true, size: r.size })) : Promise.reject())
        .catch((e: unknown) => (e instanceof Error && /isn't|no GGUF|Check the name/.test(e.message) ? { q, found: false } : { q, found: true }))
        .then(setSize);
    }, 400);
    return () => clearTimeout(t);
  }, [raw, !!typed, installed]); // eslint-disable-line react-hooks/exhaustive-deps
  const typedSize = size && size.q === raw ? size : undefined;

  const refreshLocal = async () => {
    await Promise.all([syncEngineConnection().catch(() => {}), desktop()?.ollama.status().then((st) => (st.running ? syncOllamaConnection() : undefined)).catch(() => {})]);
    toast.success("Models on this PC are up to date.", { id: "local-refresh" });
  };

  const download = (input: string, label: string, bytes?: number) => {
    setOpen(false);
    const id = `pull:${label}`;
    const b = desktop();
    const cancel = { label: "Pause", onClick: () => void b?.engine.cancel(label) };
    toast.loading(`Downloading ${label}${bytes ? ` (${formatSize(bytes)})` : ""}…`, { id, duration: Infinity, action: cancel });
    engineDownload(input, (text, pct) => toast.loading(`${text} ${label}${pct !== undefined ? `: ${pct}%` : "…"}`, { id, duration: Infinity, action: cancel }))
      .then((modelId) => {
        pick({ connectionId: ENGINE_CONN, modelId });
        toast.success(`${label} is ready. It runs on this PC in Stjarna, with no key and no credits.`, { id, duration: 8000 });
      })
      .catch((e) => {
        if (e instanceof Error && /abort/i.test(e.message)) return toast.message(`Paused ${label}. Download it again to pick up where it stopped.`, { id, duration: 6000 });
        toast.error(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : `Couldn't download ${label}.`, { id, duration: 10000 });
      });
  };

  const toggleFav = (r: ModelRef) =>
    update((s) => {
      const k = refKey(r);
      return { ...s, favorites: s.favorites.includes(k) ? s.favorites.filter((f) => f !== k) : [...s.favorites, k] };
    });

  const pick = (r: ModelRef) => {
    onChange(r);
    if (!plain) update((s) => ({ ...s, lastModel: r }));
    setOpen(false);
  };

  const row = (connId: string, connLabel: string, m: { id: string; name: string; pricing?: { input: number; output: number } }, showConn: boolean) => {
    const r = { connectionId: connId, modelId: m.id };
    const fav = favorites.includes(refKey(r));
    const selected = value && refKey(value) === refKey(r);
    return (
      <CommandItem key={refKey(r) + (showConn ? ":f" : "")} value={`${connLabel} ${m.name} ${m.id} ${showConn ? "fav" : ""}`} onSelect={() => pick(r)} className="gap-2">
        <Check className={selected ? "opacity-100" : "opacity-0"} />
        <div className="min-w-0 flex-1">
          {/* Long names (hf.co/user/repo:quant) wrap to two lines instead of hiding the part that tells them apart. */}
          <div className={m.name.length > 34 ? "line-clamp-2 break-all" : "truncate"} title={m.name}>
            {m.name}
          </div>
          {(showConn || notes[refKey(r)] || price(m.pricing) || m.id !== m.name) && (
            <div className="truncate text-xs text-muted-foreground">
              {showConn ? `${connLabel} · ` : ""}
              {notes[refKey(r)] ? <span className="text-destructive">{notes[refKey(r)]}</span> : (price(m.pricing) ?? (m.id !== m.name ? m.id : ""))}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label={fav ? `Remove ${m.name} from favorites` : `Add ${m.name} to favorites`}
          aria-pressed={fav}
          className="rounded p-1 hover:bg-accent"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            toggleFav(r);
          }}
        >
          <Star className={fav ? "fill-current text-amber-500" : "text-muted-foreground"} />
        </button>
      </CommandItem>
    );
  };

  const favRows = connections.flatMap((c) =>
    c.models.filter((m) => favorites.includes(refKey({ connectionId: c.id, modelId: m.id }))).map((m) => row(c.id, c.label, m, true)),
  );

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setSearch("");
          // Opening the menu re-reads the models on this PC, so a fresh download is already there.
          if (desktop()) {
            void syncEngineConnection().catch(() => {});
            void desktop()
              ?.ollama.status()
              .then((st) => (st.running ? syncOllamaConnection() : undefined))
              .catch(() => {});
          }
          setProvider(conns.length === 1 ? conns[0].id : undefined);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button id={id} variant="ghost" size={compact ? "sm" : "default"} role="combobox" aria-expanded={open} aria-label={label} className={compact ? "max-w-44 justify-between gap-1 font-medium sm:max-w-60" : "max-w-[60vw] justify-between gap-1 font-medium sm:max-w-sm"}>
          <span className="truncate">{current?.name ?? "Choose a model"}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,26rem)] p-0" align="start" onOpenAutoFocus={keepKeyboardDown}>
        <Command>
          <CommandInput placeholder="Search models…" value={search} onValueChange={setSearch} />
          <CommandList className="max-h-[60dvh]">
            {conns.length === 0 ? (
              // Nothing connected yet: "No model matches" reads like a broken search. Say why and offer the fix.
              <div className="grid justify-items-center gap-2 px-4 py-6 text-center text-sm">
                <p>No models connected yet.</p>
                <Button
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    dispatchEvent(new Event("moonc:open-keys"));
                  }}
                >
                  Connect a model
                </Button>
              </div>
            ) : (
              !(typed && !installed) && <CommandEmpty>No model matches.</CommandEmpty>
            )}
            {!search && (!browsing || conns.length === 1) && (auto || (autoReady && !plain)) && (
              <CommandGroup>
                <CommandItem value="auto best model for each message" onSelect={() => pick(AUTO)} className="gap-2">
                  <Check className={isAuto(value) ? "opacity-100" : "opacity-0"} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      Auto
                    </div>
                    <div className="truncate text-xs text-muted-foreground">Picks the best of your models for each message</div>
                  </div>
                </CommandItem>
              </CommandGroup>
            )}
            {!search && (!browsing || conns.length === 1) && freeCount > 0 && !plain && (
              <CommandGroup>
                <CommandItem value="free models no cost free plans" onSelect={() => pick(FREE)} className="gap-2">
                  <Check className={isFree(value) ? "opacity-100" : "opacity-0"} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      Free first <Gift className="size-3.5 text-link" />
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {freePicked
                        ? `The ${freePicked === 1 ? "free model" : `${freePicked} free models`} you picked`
                        : freeCount === 1
                          ? "Your free-plan key"
                          : `Free plans of your ${freeCount} companies`}
                      , switching when one is busy
                    </div>
                  </div>
                </CommandItem>
              </CommandGroup>
            )}
            {!search && (!browsing || conns.length === 1) && favRows.length > 0 && <CommandGroup heading="Favorites">{favRows}</CommandGroup>}
            {!search && !browsing && conns.length > 0 && (
              <CommandGroup heading="Companies">
                {conns.map((c) => (
                  <CommandItem key={c.id} value={`company ${c.label}`} onSelect={() => setProvider(c.id)} className="gap-2">
                    <Check className={value?.connectionId === c.id ? "opacity-100" : "opacity-0"} />
                    <ProviderMark id={c.providerId} name={c.label} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{c.label}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {value?.connectionId === c.id && current ? `Using ${current.name}` : `${c.models.length} model${c.models.length === 1 ? "" : "s"}`}
                      </div>
                    </div>
                    <ChevronRight className="size-4 opacity-50" />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {!search && browsing && (
              <>
                {conns.length > 1 && (
                  <CommandGroup>
                    <CommandItem value="back to all companies" onSelect={() => setProvider(undefined)} className="gap-2 text-muted-foreground">
                      <ChevronLeft className="size-4" /> All companies
                    </CommandItem>
                  </CommandGroup>
                )}
                <CommandGroup heading={browsing.label}>
                  {(expanded.includes(browsing.id) ? browsing.models : top(browsing)).map((m) => row(browsing.id, browsing.label, m, false))}
                  {onPc && (browsing.providerId === "ollama" || browsing.id === ENGINE_CONN) && (
                    <CommandItem value="refresh models on this computer ollama" onSelect={refreshLocal} className="gap-2 text-xs text-muted-foreground">
                      <RefreshCw className="size-3.5" /> Refresh models on this computer
                    </CommandItem>
                  )}
                  {!expanded.includes(browsing.id) && browsing.models.length > top(browsing).length && (
                    <CommandItem value={`${browsing.label} show all models`} onSelect={() => setExpanded((e) => [...e, browsing.id])} className="text-xs text-muted-foreground">
                      Show all {browsing.models.length} {browsing.label} models
                    </CommandItem>
                  )}
                </CommandGroup>
              </>
            )}
            {search && typed && !installed && (
              <CommandGroup heading="Download to this computer" forceMount>
                <CommandItem
                  forceMount
                  value={`download ${search}`}
                  disabled={typedSize?.found === false}
                  onSelect={() => download(raw, typedSize?.name ?? typed.name, typedSize?.size)}
                  className="gap-2"
                >
                  <Download className="size-4" />
                  <div className="min-w-0 flex-1">
                    <div className="break-all">Download {typedSize?.name ?? typed.name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {typedSize?.found === false
                        ? "Not found on Ollama or Hugging Face. Check the name."
                        : `${typedSize?.size ? formatSize(typedSize.size) : typedSize ? "Size unknown" : "Checking size…"} · runs in Stjarna on this PC, no key or credits`}
                    </div>
                  </div>
                </CommandItem>
              </CommandGroup>
            )}
            {search && onPc && (
              <CommandGroup forceMount>
                <CommandItem forceMount value={`refresh ${search}`} onSelect={refreshLocal} className="gap-2 text-xs text-muted-foreground">
                  <RefreshCw className="size-3.5" /> Refresh models on this computer
                </CommandItem>
              </CommandGroup>
            )}
            {search &&
              conns.map((c) => (
                <CommandGroup key={c.id} heading={c.label}>
                  {c.models.map((m) => row(c.id, c.label, m, false))}
                </CommandGroup>
              ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
