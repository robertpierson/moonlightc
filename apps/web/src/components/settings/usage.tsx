"use client";

import { getProvider } from "@moonc/core";
import { ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { TokenCounter } from "@/components/ui/token-counter";
import { useStore, type SavedConnection } from "@/lib/store";
import { bigNumber, budgetState, money, monthValue, REFERENCE_PRICE, summarizeUsage } from "@/lib/usage";
import { desktop, type ClaudeLimits } from "@/lib/desktop";
import { Switch } from "@/components/ui/switch";
import { update } from "@/lib/store";
import { Input } from "@/components/ui/input";

type OpenRouterUsage = { label?: string; used: number; limit: number | null; limitRemaining: number | null; freeTier: boolean; credits: { total: number; used: number } | null };

function OpenRouterCard({ conn }: { conn: SavedConnection }) {
  const [u, setU] = useState<OpenRouterUsage | { error: string }>();
  useEffect(() => {
    fetch("/api/usage/openrouter", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ apiKey: conn.apiKey }) })
      .then((r) => r.json())
      .then(setU)
      .catch(() => setU({ error: "Couldn't reach OpenRouter." }));
  }, [conn.apiKey]);
  if (!u) return <Loader2 className="size-4 animate-spin" aria-label="Loading OpenRouter usage" />;
  if ("error" in u) return <p className="text-sm text-muted-foreground">{u.error}</p>;
  const left = u.credits ? u.credits.total - u.credits.used : null;
  return (
    <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
      {[
        ["Credits left", left === null ? "–" : money(left)],
        ["Spent with this key", money(u.used)],
        ["Key spending limit", u.limit === null ? "None" : money(u.limit)],
        ["Plan", u.freeTier ? "Free tier (lower rate limits)" : "Paid"],
      ].map(([k, v]) => (
        <div key={k} className="rounded-lg border p-3">
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Settings > Usage: what you've used on this device, and live limits where the provider shares them. */
export function UsagePanel() {
  const chats = useStore((s) => s.chats);
  const connections = useStore((s) => s.connections);
  const s = useMemo(() => summarizeUsage(chats, connections.flatMap((c) => c.models)), [chats, connections]);
  const max = Math.max(1, ...s.daily.map((d) => d.tokens));
  return (
    <div className="grid gap-8">
      {s.total.messages === 0 && s.byModel.length === 0 ? (
        <p className="rounded-xl border p-4 text-sm text-muted-foreground">No messages in the last 30 days. Once you chat, this shows messages, tokens and estimated cost per day and per model.</p>
      ) : (
        <>
      <section aria-label="Last 30 days" className="grid gap-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Messages (30 days)", s.total.messages.toLocaleString()],
            ["Tokens (30 days)", s.total.tokens.toLocaleString()],
            ["Estimated cost (30 days)", money(s.total.cost)],
            ["Tokens today", s.today.tokens.toLocaleString()],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border p-3">
              <div className="text-xs text-muted-foreground">{k}</div>
              <div className="text-xl font-semibold">{v}</div>
            </div>
          ))}
        </div>
        <div aria-label="Tokens per day" className="flex h-24 items-end gap-0.5 rounded-xl border p-2">
          {s.daily.map((d) => (
            <div key={d.day} title={`${d.day}: ${d.tokens.toLocaleString()} tokens, ${money(d.cost)}`} className="flex-1 rounded-sm bg-foreground/70" style={{ height: `${Math.max(2, (d.tokens / max) * 100)}%`, opacity: d.tokens ? 1 : 0.15 }} />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Counted from replies on this device. Costs are estimates from each provider&apos;s listed prices; your provider&apos;s bill is the final word.</p>
      </section>

      <section aria-label="By model" className="grid gap-2">
        <h3 className="font-medium">By model</h3>
        {s.byModel.length ? (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-2 font-medium">Model</th>
                  <th className="p-2 text-right font-medium">Messages</th>
                  <th className="p-2 text-right font-medium">Tokens in</th>
                  <th className="p-2 text-right font-medium">Tokens out</th>
                  <th className="p-2 text-right font-medium">Est. cost</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {s.byModel.map((r) => (
                  <tr key={r.modelId}>
                    <td className="max-w-56 truncate p-2">{r.modelId}</td>
                    <td className="p-2 text-right tabular-nums">{r.messages}</td>
                    <td className="p-2 text-right tabular-nums">{r.input.toLocaleString()}</td>
                    <td className="p-2 text-right tabular-nums">{r.output.toLocaleString()}</td>
                    <td className="p-2 text-right tabular-nums">{r.cost === undefined ? "–" : money(r.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No usage yet. Send a message and it shows up here.</p>
        )}
      </section>
        </>
      )}

      <section aria-label="Limits and credits" className="grid gap-3">
        <h3 className="font-medium">Limits and credits</h3>
        {connections.length === 0 && <p className="text-sm text-muted-foreground">Connect a provider to see its limits.</p>}
        {connections.map((c) => {
          const p = getProvider(c.providerId);
          return (
            <div key={c.id} className="grid gap-2 rounded-xl border p-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-medium">{c.label}</span>
                {p.keyUrl && (
                  <a className="ml-auto text-link underline underline-offset-4" href={p.keyUrl} target="_blank" rel="noreferrer">
                    Your {p.name} account <ExternalLink className="inline size-3" />
                  </a>
                )}
              </div>
              {c.providerId === "openrouter" ? (
                <OpenRouterCard conn={c} />
              ) : (
                <p className="text-sm text-muted-foreground">{p.local ? "Runs on this computer: no limits or costs." : `${p.name} doesn't share balances or limits with apps; check them in your ${p.name} account.`}</p>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}

/** Top of Models & usage: tokens and compute this month, and how deep you are into each plan's limits. */
export function UsageDashboard() {
  const chats = useStore((s) => s.chats);
  const connections = useStore((s) => s.connections);
  const v = useMemo(() => monthValue(chats, connections.flatMap((c) => c.models)), [chats, connections]);
  return (
    <section aria-label="This month" className="grid gap-4">
      <div className="grid justify-items-center gap-3 rounded-xl bg-foreground px-3 py-6 text-background">
        <TokenCounter className="text-[clamp(1.5rem,7.5vw,3.25rem)] font-semibold" digit="mx-px rounded-md bg-background/15 px-[0.12em]" />
        <p className="text-center text-sm text-balance text-background/75">tokens used on this device. It counts while an AI writes.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Compute used", money(v.listValue), v.estimated ? `What your tokens cost at API prices (unlisted models at $${REFERENCE_PRICE.input}/$${REFERENCE_PRICE.output} per million in/out)` : "What your tokens cost at the companies' API prices, whatever plan you're on"],
          ["Tokens this month", bigNumber(v.tokens), v.tokens >= 1000 ? `${v.tokens.toLocaleString()} exactly` : "Counted from replies on this device"],
          ["Paid on API keys", money(v.spent), "Charged to keys you added, at list prices"],
        ].map(([k, big, small]) => (
          <div key={k} className="grid content-start gap-1 rounded-xl border p-4">
            <div className="text-xs text-muted-foreground">{k}</div>
            <div className="text-2xl font-semibold tabular-nums">{big}</div>
            <div className="text-xs text-muted-foreground">{small}</div>
          </div>
        ))}
      </div>
      <PlanLimits />
      <Budget spent={v.spent} />
    </section>
  );
}

const until = (iso?: string) => {
  if (!iso) return "";
  const ms = Date.parse(iso) - Date.now();
  if (!(ms > 0)) return "resets now";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.round((ms % 3_600_000) / 60_000);
  return h >= 24 ? `resets in ${Math.floor(h / 24)}d ${h % 24}h` : `resets in ${h ? `${h}h ` : ""}${m}m`;
};

/** Your Claude plan's limits, read through Claude Code on this PC. Undefined while reading, null when it can't be read. */
export function usePlanLimits(every = 60_000) {
  const hasClaude = useStore((s) => s.connections.some((c) => c.providerId === "claude-code"));
  const [limits, setLimits] = useState<ClaudeLimits | null>();
  useEffect(() => {
    const read = desktop()?.claude.limits;
    if (!hasClaude || !read) return;
    const load = () => read().then(setLimits, () => setLimits(null));
    load();
    const t = setInterval(load, every);
    return () => clearInterval(t);
  }, [hasClaude, every]);
  return limits;
}

export function LimitBar({ label, used, resetsAt, note }: { label: string; used: number; resetsAt?: string; note?: string }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="ml-auto tabular-nums">{Math.round(used)}% used</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${label} used`} aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full transition-[width] duration-500 ${used >= 90 ? "bg-destructive" : used >= 70 ? "bg-amber-500" : "bg-selected"}`} style={{ width: `${Math.min(100, used)}%` }} />
      </div>
      {(note || resetsAt) && <span className="text-xs text-muted-foreground">{note ?? until(resetsAt)}</span>}
    </div>
  );
}

/** How deep you are into each plan's limits: your Claude plan (read through Claude Code on this PC) and OpenRouter credit. */
function PlanLimits() {
  const hasClaude = useStore((s) => s.connections.some((c) => c.providerId === "claude-code"));
  const openrouter = useStore((s) => s.connections.find((c) => c.providerId === "openrouter"));
  const claude = usePlanLimits();
  if (!hasClaude && !openrouter) return null;
  const bar = (label: string, w?: { used: number; resetsAt?: string }) => w && <LimitBar label={label} {...w} />;
  return (
    <div className="grid gap-3 rounded-xl border p-4">
      <h3 className="font-medium">Your plan limits</h3>
      {hasClaude &&
        (claude ? (
          <div className="grid gap-3">
            <p className="text-xs text-muted-foreground">Claude plan, read from your Claude Code sign-in on this PC. Updates every minute.</p>
            {bar("Current 5 hours", claude.fiveHour)}
            {bar("This week, all models", claude.week)}
            {bar("This week, Opus", claude.weekOpus)}
            {bar("This week, Sonnet", claude.weekSonnet)}
          </div>
        ) : claude === null || !desktop()?.claude.limits ? (
          <p className="text-sm text-muted-foreground">Claude plan limits show in the Stjarna app on the PC where Claude Code is signed in.</p>
        ) : (
          <Loader2 className="size-4 animate-spin" aria-label="Reading your Claude limits" />
        ))}
      {openrouter && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">OpenRouter credit</p>
          <OpenRouterCard conn={openrouter} />
        </div>
      )}
    </div>
  );
}

/** A monthly budget for API keys: a warning near it, and (if you like) no more paid messages once it's reached. */
function Budget({ spent }: { spent: number }) {
  const budget = useStore((s) => s.budget);
  const state = budgetState(spent, budget?.monthly);
  const set = (patch: Partial<NonNullable<typeof budget>>) => update((s) => ({ ...s, budget: { ...s.budget, ...patch } }));
  return (
    <section aria-labelledby="budget-h" className="grid gap-3 rounded-xl border p-4">
      <div>
        <h3 id="budget-h" className="font-medium">
          Monthly budget
        </h3>
        <p className="text-sm text-muted-foreground">Spending counts paid models whose price the company lists. When you stop at the budget, every paid model waits; Free and local models keep working.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span>$</span>
          <Input
            type="number"
            min={0}
            step={1}
            inputMode="decimal"
            aria-label="Monthly budget in dollars"
            placeholder="No budget"
            value={budget?.monthly ?? ""}
            onChange={(e) => set({ monthly: e.target.value === "" ? undefined : Math.max(0, Number(e.target.value)) })}
            className="w-28"
          />
          <span className="text-muted-foreground">a month</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={!!budget?.stop} onCheckedChange={(on) => set({ stop: on })} disabled={!budget?.monthly} />
          Stop paid messages when I reach it
        </label>
      </div>
      {state && (
        <div className="grid gap-1.5">
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Budget used" aria-valuenow={Math.round(Math.min(1, state.pct) * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${state.over ? "bg-destructive" : state.near ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${Math.min(100, state.pct * 100)}%` }} />
          </div>
          <p className="text-sm text-muted-foreground">
            {money(spent)} of {money(budget!.monthly!)} used this month{state.over ? ": budget reached." : "."}
          </p>
        </div>
      )}
    </section>
  );
}
