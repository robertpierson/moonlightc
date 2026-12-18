"use client";

import { STUDIO_PROVIDERS, type MediaKind, type MediaModel } from "@moonc/core";
import { ChevronsUpDown, Columns3, Download, ImagePlus, KeyRound, Loader2, MessageSquare, Shuffle, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { mediaFileName } from "@/lib/media-name";
import { addItem, removeItem, useGallery, type GalleryItem } from "@/lib/gallery";
import { deletedToast } from "@/lib/undo";
import { useStore, type SavedConnection } from "@/lib/store";
import { improvePrompt } from "@/lib/summarize";
import { Switch } from "@/components/ui/switch";
import { keepKeyboardDown } from "@/lib/touch";

const KINDS: { id: MediaKind; label: string }[] = [
  { id: "image", label: "Image" },
  { id: "video", label: "Video" },
  { id: "speech", label: "Voice" },
];
const RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4"];

const conn = (c: SavedConnection) => ({ providerId: c.providerId, apiKey: c.apiKey, baseURL: c.baseURL });

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data;
}

const b64ToBlob = (b64: string, type: string) => new Blob([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))], { type });
const fileToDataURL = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

function ModelSelect({ models, value, onChange, loading }: { models: MediaModel[]; value: string; onChange: (id: string) => void; loading: boolean }) {
  const [open, setOpen] = useState(false);
  const current = models.find((m) => m.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-label="Studio model" className="w-full justify-between font-normal" disabled={loading || models.length === 0}>
          <span className="truncate">{loading ? "Loading models…" : (current?.name ?? (models.length ? "Choose a model" : "No models for this key"))}</span>
          {loading ? <Loader2 className="animate-spin" /> : <ChevronsUpDown className="opacity-50" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,28rem)] p-0" align="start" onOpenAutoFocus={keepKeyboardDown}>
        <Command>
          <CommandInput placeholder="Search models…" />
          <CommandList className="max-h-[50dvh]">
            <CommandEmpty>No model matches.</CommandEmpty>
            {models.map((m) => (
              <CommandItem key={m.id} value={`${m.name} ${m.id}`} onSelect={() => (onChange(m.id), setOpen(false))}>
                <div className="min-w-0">
                  <div className="truncate">{m.name}</div>
                  {m.description && <div className="truncate text-xs text-muted-foreground">{m.description}</div>}
                </div>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function download(g: GalleryItem) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(g.blob);
  a.download = mediaFileName(g);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Preview({ item, className }: { item: GalleryItem; className?: string }) {
  const url = useMemo(() => URL.createObjectURL(item.blob), [item.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  if (item.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={item.prompt} className={className} />;
  }
  if (item.kind === "video") return <video src={url} controls playsInline className={className} aria-label={item.prompt} />;
  return <audio src={url} controls className="w-full" aria-label={item.prompt} />;
}

const PROMPT_KEY = "moonc:studio-prompt";
const KIND_KEY = "moonc:studio-kind";

export function Studio({ onOpenKeys, onSendToChat }: { onOpenKeys: () => void; onSendToChat: (item: GalleryItem) => void }) {
  const connections = useStore((s) => s.connections);
  const gallery = useGallery();
  const [kind, setKind] = useState<MediaKind>(() => {
    const k = typeof localStorage === "undefined" ? null : localStorage.getItem(KIND_KEY);
    return k === "video" || k === "speech" ? k : "image";
  });
  const usable = connections.filter((c) => STUDIO_PROVIDERS.find((p) => p.id === c.providerId)?.kinds.includes(kind));
  const [connId, setConnId] = useState<string>();
  const current = usable.find((c) => c.id === connId) ?? usable[0];
  const [models, setModels] = useState<MediaModel[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelId, setModelId] = useState("");
  const [prompt, setPrompt] = useState(() => (typeof localStorage === "undefined" ? "" : (localStorage.getItem(PROMPT_KEY) ?? "")));
  const [ratio, setRatio] = useState("1:1");
  const [voice, setVoice] = useState("");
  const [startImage, setStartImage] = useState<string>();
  const [busy, setBusy] = useState<string>();
  // Why the last try failed, kept on screen: a video can fail minutes in, after the toast is long gone.
  const [failed, setFailed] = useState<string>();
  const [result, setResult] = useState<GalleryItem>();
  // Compare: the same prompt on up to 3 image models at once, side by side with how long each took.
  const [comparing, setComparing] = useState(false);
  const [picks, setPicks] = useState<string[]>([]);
  const [compared, setCompared] = useState<{ modelId: string; item?: GalleryItem; seconds?: number; error?: string }[]>([]);
  const [improving, setImproving] = useState(false);
  const [filter, setFilter] = useState<MediaKind | "all">("all");
  const [limit, setLimit] = useState(24);
  const cancelled = useRef(false);
  // What you were writing, and whether it was an image, video or voice, are still there when you come back to Studio.
  useEffect(() => {
    try {
      if (prompt) localStorage.setItem(PROMPT_KEY, prompt);
      else localStorage.removeItem(PROMPT_KEY);
      localStorage.setItem(KIND_KEY, kind);
    } catch {}
  }, [prompt, kind]);

  const currentKey = current ? `${current.id}:${kind}` : "";
  useEffect(() => {
    if (!current) return;
    let stale = false;
    queueMicrotask(() => setLoadingModels(true));
    post<{ models: MediaModel[] }>("/api/studio/models", { connection: conn(current), kind })
      .then((d) => {
        if (stale) return;
        setModels(d.models);
        setModelId((m) => (d.models.some((x) => x.id === m) ? m : (d.models[0]?.id ?? "")));
      })
      .catch((e: Error) => !stale && (toast.error(e.message), setModels([])))
      .finally(() => !stale && setLoadingModels(false));
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey]);

  async function improve() {
    const before = prompt;
    setImproving(true);
    try {
      const better = await improvePrompt(prompt, kind === "video" ? "video" : "image");
      setPrompt(better);
      toast.success("Prompt improved.", { action: { label: "Undo", onClick: () => setPrompt(before) } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg === "Pick a model first." ? "Improve prompt uses a chat model. Connect one in Models and keys (Free works too)." : msg);
    } finally {
      setImproving(false);
    }
  }

  async function compare() {
    if (!current) return;
    const chosen = picks.filter((id) => models.some((m) => m.id === id));
    setResult(undefined);
    setCompared(chosen.map((id) => ({ modelId: id })));
    setBusy(`Painting on ${chosen.length} models…`);
    await Promise.all(
      chosen.map(async (id) => {
        const started = Date.now();
        try {
          const d = await post<{ base64: string; mediaType: string }>("/api/studio/generate", { connection: conn(current), kind: "image", modelId: id, prompt, aspectRatio: ratio });
          const item: GalleryItem = { id: crypto.randomUUID(), kind: "image", prompt, providerId: current.providerId, modelId: id, mediaType: d.mediaType, blob: b64ToBlob(d.base64, d.mediaType), createdAt: Date.now() };
          await addItem(item);
          setCompared((rows) => rows.map((r) => (r.modelId === id ? { ...r, item, seconds: Math.round((Date.now() - started) / 100) / 10 } : r)));
        } catch (err) {
          setCompared((rows) => rows.map((r) => (r.modelId === id ? { ...r, error: err instanceof Error ? err.message : String(err) } : r)));
        }
      }),
    );
    setBusy(undefined);
    toast.success("Every picture is saved to your gallery.");
  }

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (comparing && kind === "image") return void (picks.length >= 2 && prompt.trim() && compare());
    if (!current || !modelId || !prompt.trim()) return;
    setCompared([]);
    cancelled.current = false;
    setResult(undefined);
    setFailed(undefined);
    const base = { connection: conn(current), kind, modelId, prompt, aspectRatio: kind === "speech" ? undefined : ratio };
    try {
      let blob: Blob;
      let mediaType: string;
      let seed: number | undefined;
      if (kind === "video") {
        setBusy("Starting the video…");
        const { operation } = await post<{ operation: unknown }>("/api/studio/video", { ...base, image: startImage });
        const started = Date.now();
        for (;;) {
          if (cancelled.current) return setBusy(undefined);
          await new Promise((r) => setTimeout(r, 5000));
          setBusy(`Making your video… ${Math.round((Date.now() - started) / 1000)}s (videos usually take 1–5 minutes)`);
          const s = await post<{ status: string; url?: string; base64?: string; mediaType?: string; error?: string }>("/api/studio/video", { ...base, action: "status", operation });
          if (s.status === "failed") throw new Error(s.error);
          if (s.status !== "completed") continue;
          mediaType = s.mediaType ?? "video/mp4";
          if (s.base64) blob = b64ToBlob(s.base64, mediaType);
          else {
            setBusy("Downloading the video…");
            const r = await fetch(s.url!);
            if (!r.ok) throw new Error("The video finished but couldn't be downloaded. Try again.");
            blob = await r.blob();
          }
          break;
        }
      } else {
        setBusy(kind === "image" ? "Painting…" : "Recording the voice…");
        const d = await post<{ base64: string; mediaType: string; meta?: Record<string, { seed?: number }> | null }>("/api/studio/generate", { ...base, voice: voice || undefined });
        mediaType = d.mediaType;
        blob = b64ToBlob(d.base64, mediaType);
        seed = Object.values(d.meta ?? {}).find((m) => typeof m?.seed === "number")?.seed;
      }
      const item: GalleryItem = { id: crypto.randomUUID(), kind, prompt, providerId: current.providerId, modelId, mediaType: mediaType!, blob: blob!, seed, createdAt: Date.now() };
      await addItem(item);
      setResult(item);
      toast.success("Saved to your gallery.");
    } catch (err) {
      const msg = (err instanceof Error ? err.message : String(err)) || "That didn't work.";
      setFailed(msg);
      toast.error(msg);
    } finally {
      setBusy(undefined);
    }
  }

  const remix = (item: GalleryItem) => {
    setKind(item.kind);
    setPrompt(item.prompt);
    const c = connections.find((x) => x.providerId === item.providerId);
    if (c) setConnId(c.id);
    setModelId(item.modelId);
    // The page scrolls inside Studio's own panel, not the window, so bring the prompt itself into view.
    requestAnimationFrame(() => {
      const box = document.getElementById("studio-prompt");
      box?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (!matchMedia("(pointer: coarse) and (hover: none)").matches) box?.focus({ preventScroll: true });
    });
  };

  const shown = gallery.filter((g) => filter === "all" || g.kind === filter);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-6">
        <section aria-labelledby="studio-h" className="grid gap-4 rounded-xl border p-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="studio-h" className="mr-auto text-lg font-semibold">Studio</h2>
            <div role="tablist" aria-label="Media type" className="flex rounded-lg bg-muted p-0.5">
              {KINDS.map((k) => (
                <Button key={k.id} role="tab" aria-selected={kind === k.id} size="sm" variant={kind === k.id ? "secondary" : "ghost"} onClick={() => setKind(k.id)}>
                  {k.label}
                </Button>
              ))}
            </div>
          </div>

          {usable.length === 0 ? (
            <div className="grid justify-items-start gap-3 py-4">
              <p className="text-sm text-muted-foreground">
                {kind === "image" && "Images work with a fal, OpenAI, Google, xAI or Replicate key."}
                {kind === "video" && "Video works with a fal, xAI or Replicate key. fal includes Veo, Kling, Luma and more."}
                {kind === "speech" && "Voices work with a fal, OpenAI or ElevenLabs key."}
              </p>
              <Button onClick={onOpenKeys}>
                <KeyRound /> Add a key
              </Button>
            </div>
          ) : (
            <form onSubmit={generate} className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="studio-provider">Provider</Label>
                  <Select value={current?.id} onValueChange={setConnId}>
                    <SelectTrigger id="studio-provider" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {usable.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {!(comparing && kind === "image") && (
                  <div className="grid gap-1.5">
                    <Label>Model</Label>
                    <ModelSelect models={models} value={modelId} onChange={setModelId} loading={loadingModels} />
                  </div>
                )}
              </div>
              {kind === "image" && models.length > 1 && (
                <div className="grid gap-2">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={comparing} onCheckedChange={setComparing} />
                    Compare models: same prompt, up to 3 at once
                  </label>
                  {comparing && (
                    <div role="group" aria-label="Models to compare" className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                      {models.map((m) => {
                        const on = picks.includes(m.id);
                        return (
                          <Button
                            key={m.id}
                            type="button"
                            size="sm"
                            variant={on ? "secondary" : "outline"}
                            aria-pressed={on}
                            disabled={!on && picks.length >= 3}
                            onClick={() => setPicks((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))}
                          >
                            {m.name}
                          </Button>
                        );
                      })}
                    </div>
                  )}
                  {comparing && picks.length < 2 && <p className="text-xs text-muted-foreground">Pick 2 or 3 models.</p>}
                </div>
              )}
              <div className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="studio-prompt">{kind === "speech" ? "Text to speak" : "Describe what you want"}</Label>
                  {kind !== "speech" && (
                    <Button type="button" size="xs" variant="ghost" disabled={!prompt.trim() || improving || !!busy} onClick={improve} title="Rewrite your idea as a detailed prompt (uses your chat model)">
                      {improving ? <Loader2 className="animate-spin" /> : <Wand2 />} Improve prompt
                    </Button>
                  )}
                </div>
                <Textarea
                  id="studio-prompt"
                  className="min-h-24"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  // Enter makes it, like sending a chat message, and Shift+Enter adds a line. On a phone the keyboard's
                  // return key adds a line and the button makes it. Nothing happens while the button can't be pressed.
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                    if (!(e.ctrlKey || e.metaKey) && matchMedia("(pointer: coarse) and (hover: none)").matches) return;
                    e.preventDefault();
                    const go = e.currentTarget.form?.querySelector<HTMLButtonElement>('button[type="submit"]');
                    if (go && !go.disabled) go.click();
                  }}
                  placeholder={kind === "speech" ? "Hello! This is my new voice." : "A lighthouse on a cliff under a full moon, oil painting"}
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                {kind !== "speech" ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="studio-ratio">Shape</Label>
                    <Select value={ratio} onValueChange={setRatio}>
                      <SelectTrigger id="studio-ratio" className="w-28">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RATIOS.map((r) => (
                          <SelectItem key={r} value={r}>
                            {r}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="grid gap-1.5">
                    <Label htmlFor="studio-voice">Voice (optional)</Label>
                    <Input id="studio-voice" className="w-56" value={voice} onChange={(e) => setVoice(e.target.value)} placeholder="Provider's voice name or ID" />
                  </div>
                )}
                {kind === "video" && (
                  <div className="grid gap-1.5">
                    <Label>Start from an image (optional)</Label>
                    {startImage ? (
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={startImage} alt="Start frame" className="size-9 rounded object-cover" />
                        <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove start image" onClick={() => setStartImage(undefined)}>
                          <X />
                        </Button>
                      </div>
                    ) : (
                      <Button type="button" variant="outline" asChild>
                        <label>
                          <ImagePlus /> Choose image
                          <input type="file" accept="image/*" className="sr-only" onChange={async (e) => e.target.files?.[0] && setStartImage(await fileToDataURL(e.target.files[0]))} />
                        </label>
                      </Button>
                    )}
                  </div>
                )}
                <div className="ml-auto flex gap-2">
                  {busy && kind === "video" && (
                    <Button type="button" variant="ghost" onClick={() => (cancelled.current = true)}>
                      Stop waiting
                    </Button>
                  )}
                  <Button type="submit" disabled={!!busy || !prompt.trim() || (comparing && kind === "image" ? picks.length < 2 : !modelId)}>
                    {busy ? <Loader2 className="animate-spin" /> : comparing && kind === "image" ? <Columns3 /> : <Sparkles />} {comparing && kind === "image" ? `Compare ${picks.length || ""}`.trim() : "Generate"}
                  </Button>
                </div>
              </div>
              {busy && (
                <p role="status" className="text-sm text-muted-foreground">
                  {busy}
                </p>
              )}
              {failed && !busy && (
                <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm">
                  <span className="min-w-0 flex-1 break-words">{failed}</span>
                  <Button type="submit" size="sm" variant="outline">
                    Try again
                  </Button>
                </div>
              )}
            </form>
          )}
          {result && <Preview item={result} className="max-h-[60dvh] w-full rounded-lg object-contain" />}
          {compared.length > 0 && (
            <ul aria-label="Compared pictures" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {compared.map((r) => (
                <li key={r.modelId} className="grid gap-1.5">
                  {r.item ? (
                    <Preview item={r.item} className="aspect-square w-full rounded-lg bg-muted object-cover" />
                  ) : (
                    <div className="grid aspect-square w-full place-items-center rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground">
                      {r.error ?? <Loader2 className="animate-spin" aria-label="Painting" />}
                    </div>
                  )}
                  <p className="text-sm">
                    <span className="font-medium">{models.find((m) => m.id === r.modelId)?.name ?? r.modelId}</span>
                    {r.seconds !== undefined && <span className="text-muted-foreground"> in {r.seconds}s</span>}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Once you've made things, the gallery leads and the maker sits under it. */}
        <section aria-labelledby="gallery-h" className={gallery.length ? "order-first" : undefined}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 id="gallery-h" className="mr-auto text-lg font-semibold">
              Gallery
            </h3>
            {/* Filters only help once there is something to filter. */}
            {gallery.length > 0 &&
              (["all", "image", "video", "speech"] as const).map((f) => (
              <Button key={f} size="sm" variant={filter === f ? "secondary" : "ghost"} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f === "speech" ? "Voice" : f[0].toUpperCase() + f.slice(1)}
              </Button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {gallery.length === 0 ? "Everything you make is saved here on this device." : `No ${filter === "speech" ? "voice clips" : `${filter}s`} yet.`}
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {shown.slice(0, limit).map((g) => (
                <li key={g.id} className="flex flex-col gap-2 rounded-xl border p-3">
                  <Preview item={g} className="aspect-square w-full rounded-lg bg-muted object-cover" />
                  <p className="line-clamp-2 text-sm">{g.prompt}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {g.modelId}
                    {g.seed !== undefined ? ` · seed ${g.seed}` : ""} · {new Date(g.createdAt).toLocaleString()}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-1">
                    <Button size="xs" variant="outline" onClick={() => remix(g)}>
                      <Shuffle /> Remix
                    </Button>
                    {g.kind === "image" && (
                      <Button size="xs" variant="outline" onClick={() => onSendToChat(g)}>
                        <MessageSquare /> Send to chat
                      </Button>
                    )}
                    <Button size="xs" variant="outline" onClick={() => download(g)}>
                      <Download /> Download
                    </Button>
                    <Button size="icon-xs" variant="ghost" aria-label="Delete from gallery" onClick={() => removeItem(g.id).then(() => deletedToast("it from your gallery", () => addItem(g)))}>
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {shown.length > limit && (
            <Button variant="outline" className="mt-3" onClick={() => setLimit((n) => n + 24)}>
              Show more ({shown.length - limit} more)
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}
