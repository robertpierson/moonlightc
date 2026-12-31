"use client";

import { Cpu, Download, Loader2, Pause, RefreshCw, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { desktop, type EngineFit, type EngineModel, type EngineStatus } from "@/lib/desktop";
import { ABLITERATED_CATALOG, ENGINE_CATALOG, type CatalogModel } from "@/lib/engine-catalog";
import { ENGINE_CONN, engineDownload, syncEngineConnection } from "@/lib/engine";
import { removeFromOllama } from "@/lib/ollama";
import { formatSize } from "@/lib/ollama-name";
import { useKeepGoing } from "@/lib/keep-going";
import { updateNow } from "@/lib/store";

const ADULT = "moonc:abliterated-on";

/** A name to download as is (no spaces, has a tag, an owner or a link), as opposed to words to search for. */
const isModelName = (t: string) => !!t && !/\s/.test(t) && (/^(https?:\/\/|hf\.co\/|huggingface\.co\/)/i.test(t) || /:/.test(t) || /^[\w.-]+\/[\w.-]+$/.test(t));

/** Hugging Face models with GGUF files, most downloaded first. Each shows its size and fit when it loads. */
async function searchHf(text: string): Promise<CatalogModel[]> {
  const r = await fetch(`https://huggingface.co/api/models?search=${encodeURIComponent(text)}&filter=gguf&sort=downloads&limit=15`);
  if (!r.ok) throw new Error(String(r.status));
  const list = (await r.json()) as { id: string; downloads?: number }[];
  return list.map((m) => ({ name: `hf.co/${m.id}`, title: m.id, about: "", license: `${(m.downloads ?? 0).toLocaleString()} downloads` }));
}
const clean = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
const where = (f?: EngineFit) =>
  !f ? undefined : !f.fits ? "Too big for this PC" : f.where === "gpu" ? "Runs fully on your graphics card" : f.where === "split" ? "Runs on graphics card and memory" : "Runs on the processor (slower)";

/** One downloadable model: its size and whether it fits, read live. */
function CatalogRow({ m, busy, onGet }: { m: CatalogModel; busy: boolean; onGet: (m: CatalogModel, size?: number) => void }) {
  const b = desktop()!;
  const [info, setInfo] = useState<{ size?: number; fit?: EngineFit; error?: string }>();
  useEffect(() => {
    let live = true;
    b.engine
      .size(m.name)
      .then(async (r) => ({ size: r.size, fit: await b.engine.fit(r.size) }))
      .catch((e) => ({ error: clean(e) }))
      .then((v) => live && setInfo(v));
    return () => void (live = false);
  }, [b, m.name]);
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium wrap-anywhere">{m.title}</p>
        {m.about && <p className="text-sm text-muted-foreground">{m.about}</p>}
        <p className="mt-1 wrap-anywhere text-xs text-muted-foreground">
          {m.name !== m.title ? `${m.name} · ` : ""}
          {m.license}
          {info?.size ? ` · ${formatSize(info.size)}` : ""}
          {info?.fit ? ` · ${where(info.fit)}` : ""}
          {info?.error ? ` · ${info.error}` : ""}
        </p>
      </div>
      <Button size="sm" variant="outline" disabled={busy || !!info?.error || info?.fit?.fits === false} onClick={() => onGet(m, info?.size)}>
        <Download /> Download
      </Button>
    </li>
  );
}

/** Stjarna's own engine: run models on this PC without Ollama, and download good ones. */
export function EngineModels({ onChat }: { onChat: () => void }) {
  const b = desktop()!;
  const [st, setSt] = useState<EngineStatus>();
  const [list, setList] = useState<EngineModel[]>([]);
  const [setup, setSetup] = useState<{ pct: number; stage: string }>();
  const [job, setJob] = useState<{ name: string; text: string; download?: string }>();
  useKeepGoing({ id: "engine", busy: !!job || !!setup });
  const [q, setQ] = useState("");
  const [found, setFound] = useState<CatalogModel[]>();
  const [searching, setSearching] = useState(false);
  const [adult, setAdult] = useState(() => typeof localStorage !== "undefined" && localStorage.getItem(ADULT) === "1");

  const refresh = useCallback(async () => {
    const s = await b.engine.status();
    setSt(s);
    setList(s.installed ? await b.engine.models() : []);
    await syncEngineConnection().catch(() => {});
  }, [b]);
  useEffect(() => {
    queueMicrotask(refresh);
  }, [refresh]);

  const install = async () => {
    setSetup({ pct: 0, stage: "Starting" });
    try {
      await b.engine.install((pct, stage) => setSetup({ pct, stage }));
      toast.success("Stjarna's engine is ready. Models on this PC now run inside Stjarna.");
    } catch (e) {
      toast.error(clean(e));
    } finally {
      setSetup(undefined);
      refresh();
    }
  };

  const get = async (name: string, label = name, size?: number) => {
    setJob({ name: label, text: size ? `Starting (${formatSize(size)})` : "Starting" });
    try {
      const id = await engineDownload(name, (text, pct, download) => setJob({ name: label, download, text: pct !== undefined ? `${text}: ${pct}%` : text }));
      toast.success(`${label} is ready in the model menu.`, {
        action: {
          label: "Chat",
          onClick: () => {
            // Chat with the model that was just downloaded, not the one from before.
            updateNow((s) => ({ ...s, lastModel: { connectionId: ENGINE_CONN, modelId: id } }));
            onChat();
          },
        },
      });
    } catch (e) {
      const msg = clean(e);
      if (/abort/i.test(msg)) toast.message(`Paused ${label}. Download it again to pick up where it stopped.`);
      else toast.error(msg);
    } finally {
      setJob(undefined);
      refresh();
    }
  };

  return (
    <section aria-labelledby="engine-h" className="grid gap-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-center gap-4">
        <Cpu className="size-5 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <h2 id="engine-h" className="text-lg font-semibold">Local models</h2>
          <p className="text-sm text-muted-foreground">
            {!st
              ? "Checking…"
              : st.installed
                ? `Stjarna runs models on this PC by itself. ${st.backend === "cuda" ? "Uses your NVIDIA graphics card." : st.backend === "vulkan" ? "Uses your graphics card." : st.backend === "metal" ? "Uses your Mac's graphics." : "Uses your processor."}${st.model ? " A model is loaded now." : ""}`
                : "Stjarna runs models on this PC by itself. The engine for it is free and open source (llama.cpp), and downloads once from its official GitHub page."}
          </p>
        </div>
        {setup ? (
          <div className="grid w-64 gap-1" role="status">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary" style={{ width: `${setup.pct}%` }} />
            </div>
            <span className="text-xs text-muted-foreground">{setup.stage}…</span>
          </div>
        ) : st && !st.installed ? (
          <Button onClick={install}>
            <Download /> Get the engine
          </Button>
        ) : st ? (
          <Button variant="outline" size="sm" onClick={install}>
            <RefreshCw /> Update engine
          </Button>
        ) : null}
      </div>

      {st?.installed && (
        <div className="grid gap-2">
          <h3 className="text-sm font-medium">On this PC ({list.length})</h3>
          {list.length === 0 && <p className="text-sm text-muted-foreground">No models yet. Download one below.</p>}
          <ul className="grid gap-2">
            {list.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 wrap-anywhere">{m.name}</span>
                <span className="text-xs text-muted-foreground">{formatSize(m.size)}</span>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Delete ${m.name}`}
                  onClick={async () => {
                    if (!confirm(`Delete ${m.name} from this PC? You can download it again later.`)) return;
                    // Ollama deletes the ones it downloaded, so its own list stays right.
                    await (m.source === "ollama" ? removeFromOllama(m.id.replace(/^ollama\//, "")) : b.engine.remove(m.id)).catch((e) => toast.error(clean(e)));
                    refresh();
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const text = q.trim();
          if (!text) return;
          // A full name (hf.co/owner/repo:Q4_K_M, a Hugging Face link, qwen3.5:9b) downloads straight away; words search.
          if (isModelName(text)) {
            setFound(undefined);
            return get(text);
          }
          setSearching(true);
          try {
            setFound(await searchHf(text));
          } catch {
            toast.error("Couldn't reach Hugging Face. Check your internet connection.");
          } finally {
            setSearching(false);
          }
        }}
      >
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, like muse glimmer abliterated, or paste a name like hf.co/user/model-GGUF:Q4_K_M" aria-label="Find or paste a model" className="min-w-0 flex-1" />
        <Button type="submit" disabled={!q.trim() || !!job || searching}>
          {searching ? <Loader2 className="animate-spin" /> : isModelName(q.trim()) ? <Download /> : <Search />} {isModelName(q.trim()) ? "Download" : "Search"}
        </Button>
      </form>
      {found && (
        <div className="grid gap-2">
          <h3 className="text-sm font-medium">{found.length ? `Results from Hugging Face (${found.length})` : "No models match. Try fewer words."}</h3>
          <ul className="grid gap-2" aria-label="Search results">
            {found.map((m) => (
              <CatalogRow key={m.name} m={m} busy={!!job} onGet={(x, size) => get(x.name, x.title, size)} />
            ))}
          </ul>
        </div>
      )}
      {job && (
        <div className="flex items-center gap-2 text-sm" role="status">
          <Loader2 className="size-4 animate-spin" />
          <span className="min-w-0 flex-1 wrap-anywhere">
            {job.name}: {job.text}
          </span>
          <Button size="sm" variant="ghost" disabled={!job.download} onClick={() => void b.engine.cancel(job.download!)}>
            <Pause /> Pause
          </Button>
        </div>
      )}

      <div className="grid gap-2">
        <h3 className="text-sm font-medium">Good models to start with</h3>
        <ul className="grid gap-2">
          {ENGINE_CATALOG.map((m) => (
            <CatalogRow key={m.name} m={m} busy={!!job} onGet={(x, size) => get(x.name, x.title, size)} />
          ))}
        </ul>
      </div>

      <div className="grid gap-2 rounded-lg bg-muted/40 p-3">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-medium">Abliterated models</h3>
            <p className="text-xs text-muted-foreground">These models have most of their safety limits removed, so they answer things others refuse. For adults only. You are responsible for how you use them.</p>
          </div>
          <Switch
            checked={adult}
            aria-label="Show abliterated models"
            onCheckedChange={(v) => {
              if (v && !confirm("Show abliterated models? They have fewer safety limits and are for adults (18+) only.")) return;
              setAdult(v);
              localStorage.setItem(ADULT, v ? "1" : "0");
            }}
          />
        </div>
        {adult && (
          <ul className="grid gap-2">
            {ABLITERATED_CATALOG.map((m) => (
              <CatalogRow key={m.name} m={m} busy={!!job} onGet={(x, size) => get(x.name, x.title, size)} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
