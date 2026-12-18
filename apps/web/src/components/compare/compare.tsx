"use client";

import dynamic from "next/dynamic";
import { DefaultChatTransport, type ChatTransport, type UIMessage, type UIMessageChunk } from "ai";
import { Columns2, Loader2, Merge, MessageSquarePlus, Plus, Share2, Square, X } from "lucide-react";
import { MoonLoader } from "@/components/chat/moon-loader";
import { toast } from "sonner";
import { handOn, shareShowdown, shareTitle, useSharingOn } from "@/lib/share";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ModelPicker } from "@/components/chat/model-picker";
import { classifyTask, isAuto, resolveAuto } from "@/lib/auto-model";
import { freePool, isFree } from "@/lib/free-models";
import { routeLocal } from "@/lib/local-transport";
import { findModel, getState, saveChat, useStore, type ModelRef } from "@/lib/store";
import { FreeKeyStart } from "@/components/chat/free-key-start";

const Markdown = dynamic(() => import("@/components/chat/markdown"), { ssr: false });

type Column = { model?: ModelRef; text: string; status: "idle" | "running" | "done" | "error"; error?: string; firstMs?: number; totalMs?: number };

/** The model a column really uses: Free and Auto become the model they stand for. */
function resolve(r: ModelRef | undefined, question = "") {
  const s = getState();
  if (isFree(r)) return findModel(freePool(s.connections, s.freePicks)[0]);
  if (isAuto(r)) return findModel(resolveAuto(classifyTask(question), s.autoPicks));
  return findModel(r);
}
const nameOf = (r?: ModelRef) => resolve(r)?.model.name ?? "No model";
const same = (a?: ModelRef, b?: ModelRef) => !!a && !!b && a.connectionId === b.connectionId && a.modelId === b.modelId;

/** Start with two different models you have (your last one first), so a comparison is one click. */
function startingModels(): (ModelRef | undefined)[] {
  const s = getState();
  const refs = s.connections.flatMap((c) => c.models.map((m) => ({ connectionId: c.id, modelId: m.id })));
  const first = s.lastModel && findModel(s.lastModel) ? s.lastModel : refs[0];
  // Prefer a second model from another company, so the answers really differ.
  const second = refs.find((r) => first && r.connectionId !== first.connectionId) ?? refs.find((r) => !same(r, first));
  return [first, second];
}

/** Questions where models tend to answer differently, so the first showdown is worth a look (and a share). */
const IDEAS = ["Write a two-line poem about Mondays", "Explain black holes to a 10-year-old", "Plan a fun date night for under $20"];

let pending = "";
/** Fill in the question the next time Compare opens (from "Compare answers" on a chat message). */
export function setComparePrompt(text: string) {
  pending = text;
}

/** Ask several models the same thing side by side, then carry on with the answer you like best. */
export function Compare({ onOpenChat, onOpenKeys }: { onOpenChat: (id: string) => void; onOpenKeys: () => void }) {
  const hasModels = useStore((s) => s.connections.some((c) => c.models.length > 0));
  const [prompt, setPrompt] = useState(() => {
    const p = pending;
    pending = "";
    return p;
  });
  const [asked, setAsked] = useState("");
  const [cols, setCols] = useState<Column[]>(() => {
    return startingModels().map((model) => ({ model, text: "", status: "idle" as const }));
  });
  const stops = useRef<AbortController[]>([]);
  const [merged, setMerged] = useState<{ text: string; status: "running" | "done" | "error"; error?: string }>();

  const running = cols.some((c) => c.status === "running") || merged?.status === "running";
  const sharingOn = useSharingOn();
  const finished = cols.filter((c) => c.status === "done" && c.text.trim());
  const [sharing, setSharing] = useState(false);

  // One link with the question and every model's answer side by side, for a group chat or a post.
  async function shareIt() {
    setSharing(true);
    try {
      const url = await shareShowdown(asked, finished.map((c) => ({ model: nameOf(c.model), text: c.text })));
      const how = await handOn(url, `Showdown: ${shareTitle(asked)}`);
      if (how === "copied") toast.success("Link copied. Anyone with it can see this showdown.", { description: url });
      else if (how === "shown") toast("Here's your link. Anyone with it can see this showdown.", { description: url, duration: 15000 });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSharing(false);
    }
  }

  const patch = (i: number, p: Partial<Column>) => setCols((cs) => cs.map((c, j) => (j === i ? { ...c, ...p } : c)));

  /** Stream one model's answer to a question; onText gets the text so far. */
  async function ask(model: ModelRef | undefined, question: string, signal: AbortSignal, onText: (text: string, firstMs: number) => void) {
    const found = resolve(model, question);
    if (!found) throw new Error("Pick a model for this column.");
    const { apiKey, providerId, baseURL } = found.conn;
    const body = { connection: { apiKey, providerId, baseURL }, modelId: found.model.id, thinking: getState().thinking };
    const transport: ChatTransport<UIMessage> = routeLocal(new DefaultChatTransport({ api: "/api/chat" }), () => body);
    const start = performance.now();
    const user: UIMessage = { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: question }] };
    const stream = await transport.sendMessages({ trigger: "submit-message", chatId: `compare-${crypto.randomUUID()}`, messageId: undefined, messages: [user], abortSignal: signal, body } as Parameters<ChatTransport<UIMessage>["sendMessages"]>[0]);
    const reader = (stream as ReadableStream<UIMessageChunk>).getReader();
    let text = "";
    let first: number | undefined;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.type === "text-delta") {
        first ??= performance.now() - start;
        text += value.delta;
        onText(text, first);
      } else if (value.type === "error") throw new Error(value.errorText);
    }
    return performance.now() - start;
  }

  async function runOne(i: number, model: ModelRef | undefined, question: string, signal: AbortSignal) {
    try {
      const total = await ask(model, question, signal, (text, firstMs) => patch(i, { text, firstMs }));
      patch(i, { status: "done", totalMs: total });
    } catch (e) {
      if (signal.aborted) return patch(i, { status: "done" });
      patch(i, { status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  }

  // One answer built from all of them, with where they disagree, by the first column's model.
  async function combine() {
    const done = cols.filter((c) => c.status === "done" && c.text);
    const stop = new AbortController();
    stops.current = [stop];
    setMerged({ text: "", status: "running" });
    const question = [
      `Question: ${asked}`,
      ...done.map((c, i) => `Answer ${i + 1} (${nameOf(c.model)}):\n${c.text}`),
      "Write the single best answer to the question, using what each answer got right and dropping mistakes. Then add a short section \"Where they disagree\" with each real disagreement and which side is right, or say they agree.",
    ].join("\n\n");
    try {
      await ask(done[0].model, question, stop.signal, (text) => setMerged({ text, status: "running" }));
      setMerged((m) => ({ text: m?.text ?? "", status: "done" }));
    } catch (e) {
      setMerged((m) => (stop.signal.aborted ? { text: m?.text ?? "", status: "done" } : { text: "", status: "error", error: e instanceof Error ? e.message : String(e) }));
    }
  }

  function run() {
    const question = prompt.trim();
    if (!question || running) return;
    setAsked(question);
    setMerged(undefined);
    stops.current.forEach((s) => s.abort());
    stops.current = cols.map(() => new AbortController());
    setCols((cs) => cs.map((c) => ({ ...c, text: "", status: "running", error: undefined, firstMs: undefined, totalMs: undefined })));
    cols.forEach((c, i) => void runOne(i, c.model, question, stops.current[i].signal));
  }

  function keep(i: number) {
    const c = i < 0 ? { model: cols[0].model, text: merged?.text ?? "" } : cols[i];
    const id = crypto.randomUUID();
    saveChat({
      id,
      title: asked.slice(0, 60),
      model: c.model,
      updatedAt: Date.now(),
      messages: [
        { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: asked }] },
        { id: crypto.randomUUID(), role: "assistant", parts: [{ type: "text", text: c.text }] },
      ],
    });
    onOpenChat(id);
  }

  const secs = (ms?: number) => (ms === undefined ? "" : `${(ms / 1000).toFixed(1)}s`);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-6">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <Columns2 className="size-5" /> Ask several models
          </h1>
          <p className="text-sm text-muted-foreground">Get a second opinion before you trust an answer. Ask up to three models at once, combine them into one answer that shows where they disagree, and carry on from the one you want.</p>
        </div>
        {!hasModels ? (
          // Google's free key unlocks several models at once, which is all Compare needs.
          <FreeKeyStart onOpenKeys={onOpenKeys} onConnected={() => {}} connectedNote="Google connected. Pick two models and ask." />
        ) : (
          <>
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
            >
              <Textarea
                aria-label="Question to compare"
                placeholder="Ask something to compare…"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    run();
                  }
                }}
                rows={3}
              />
              {!prompt.trim() && !asked && (
                <div role="group" aria-label="Question ideas" className="flex flex-wrap gap-2">
                  {IDEAS.map((q) => (
                    <Button key={q} type="button" size="sm" variant="outline" className="h-auto whitespace-normal py-1.5 text-left" onClick={() => setPrompt(q)}>
                      {q}
                    </Button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {running ? (
                  <Button type="button" variant="outline" onClick={() => stops.current.forEach((s) => s.abort())}>
                    <Square /> Stop
                  </Button>
                ) : (
                  <Button type="submit" disabled={!prompt.trim()}>
                    <Columns2 /> {cols.length === 3 ? "Ask all three" : "Ask both"}
                  </Button>
                )}
                {cols.length < 3 && !running && (
                  <Button type="button" variant="ghost" onClick={() => setCols((cs) => [...cs, { model: undefined, text: "", status: "idle" }])}>
                    <Plus /> Add a model
                  </Button>
                )}
              </div>
            </form>
            {sharingOn && !running && finished.length >= 2 && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-violet-500/25 bg-violet-500/10 px-4 py-3">
                <p className="min-w-0 flex-1 text-sm">
                  <span className="font-medium">Which answer wins?</span> <span className="text-muted-foreground">Send this showdown to friends and let them judge. No account needed to open it.</span>
                </p>
                <Button type="button" onClick={() => void shareIt()} disabled={sharing}>
                  {sharing ? <Loader2 className="animate-spin" /> : <Share2 />} Share this showdown
                </Button>
              </div>
            )}
            <div className={`grid gap-3 ${cols.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
              {cols.map((c, i) => (
                <section key={i} aria-label={`Answer ${i + 1}`} className="grid min-w-0 content-start gap-2 rounded-xl border bg-card p-3">
                  <div className="flex items-center gap-1">
                    <div className="min-w-0 flex-1">
                      <ModelPicker plain compact label={`Model ${i + 1}`} value={c.model} onChange={(r) => patch(i, { model: r, text: "", status: "idle", error: undefined })} />
                    </div>
                    {cols.length > 2 && !running && (
                      <Button type="button" size="icon" variant="ghost" aria-label={`Remove model ${i + 1}`} onClick={() => setCols((cs) => cs.filter((_, j) => j !== i))}>
                        <X />
                      </Button>
                    )}
                  </div>
                  {c.status === "running" && !c.text && <MoonLoader />}
                  {c.text && (
                    <div className="min-w-0 text-sm">
                      <Markdown text={c.text} streaming={c.status === "running"} />
                    </div>
                  )}
                  {c.status === "error" && (
                    <p role="alert" className="text-sm text-destructive">
                      {c.error}
                    </p>
                  )}
                  {c.status === "done" && c.text && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                      <span className="text-xs text-muted-foreground">
                        First words in {secs(c.firstMs)} · done in {secs(c.totalMs)} · {c.text.split(/\s+/).filter(Boolean).length} words
                      </span>
                      <Button type="button" size="sm" onClick={() => keep(i)}>
                        <MessageSquarePlus /> Keep this one
                      </Button>
                    </div>
                  )}
                </section>
              ))}
            </div>
            {!running && !merged && cols.filter((c) => c.status === "done" && c.text).length >= 2 && (
              <Button type="button" variant="outline" className="justify-self-start" onClick={() => void combine()}>
                <Merge /> Combine into one answer
              </Button>
            )}
            {merged && (
              <section aria-label="Combined answer" className="grid min-w-0 gap-2 rounded-xl border bg-card p-4">
                <h2 className="flex items-center gap-2 text-sm font-medium">
                  <Merge className="size-4" /> Combined answer <span className="font-normal text-muted-foreground">by {nameOf(cols[0].model)}</span>
                </h2>
                {merged.status === "running" && !merged.text && <MoonLoader label="Combining" />}
                {merged.text && (
                  <div className="min-w-0 text-sm">
                    <Markdown text={merged.text} streaming={merged.status === "running"} />
                  </div>
                )}
                {merged.status === "error" && (
                  <p role="alert" className="text-sm text-destructive">
                    {merged.error}
                  </p>
                )}
                {merged.status === "done" && merged.text && (
                  <Button type="button" size="sm" className="justify-self-end" onClick={() => keep(-1)}>
                    <MessageSquarePlus /> Keep this one
                  </Button>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
