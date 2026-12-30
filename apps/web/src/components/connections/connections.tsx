"use client";

import { ExternalLink, Loader2, Plug, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { openInAgent } from "@/lib/agent-channels";
import { OPEN_HUB_EVENT } from "@/lib/hub-tasks";
import { desktop } from "@/lib/desktop";
import { getState, update, useStore, type McpServer } from "@/lib/store";
import { beginMcpSignIn } from "@/lib/mcp-auth-client";
import { GitHubDashboard } from "./github";
import { AccountCards } from "./google";
import { XCard } from "./x";
import { count } from "@/lib/count";
import { SearchKeySection } from "@/components/chat/keys-dialog";

const GITHUB_MCP = "https://api.githubcopilot.com/mcp/";

export async function fetchTools(s: Partial<McpServer>) {
  const res = await fetch("/api/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(s) });
  const data = (await res.json().catch(() => ({}))) as { tools?: McpServer["tools"]; error?: string; needsAuth?: boolean };
  if (data.needsAuth) throw new NeedsSignIn();
  if (!res.ok || !data.tools) throw new Error(data.error ?? "Couldn't connect. Try again.");
  return data.tools;
}

export class NeedsSignIn extends Error {}

export const save = (s: McpServer) => update((st) => ({ ...st, mcpServers: [...(st.mcpServers ?? []).filter((x) => x.id !== s.id), s] }));
const patch = (id: string, p: Partial<McpServer>) => update((st) => ({ ...st, mcpServers: (st.mcpServers ?? []).map((x) => (x.id === id ? { ...x, ...p } : x)) }));

function AddConnector({ preset, onDone }: { preset?: "github"; onDone: () => void }) {
  const isDesktop = !!desktop();
  const [kind, setKind] = useState<"http" | "stdio">("http");
  const [name, setName] = useState(preset === "github" ? "GitHub" : "");
  const [url, setUrl] = useState(preset === "github" ? GITHUB_MCP : "");
  const [token, setToken] = useState("");
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const parts = command.trim().split(/\s+/);
      const base: Partial<McpServer> =
        kind === "http" ? { id: crypto.randomUUID(), name: name.trim(), kind, url: withScheme(url), token: token.trim() || undefined } : { id: crypto.randomUUID(), name: name.trim(), kind, command: parts[0], args: parts.slice(1) };
      if (kind === "stdio" && !(await desktop()!.mcp.approve(base.command!, base.args!))) {
        setBusy(false);
        return setError("Not allowed. The connector wasn't added.");
      }
      let tools: McpServer["tools"];
      try {
        tools = await fetchTools(base);
      } catch (err) {
        if (!(err instanceof NeedsSignIn)) throw err;
        await beginMcpSignIn({ id: base.id!, name: base.name!, url: base.url! }); // leaves the page or opens the browser
        setBusy(false);
        return onDone();
      }
      save({ ...(base as McpServer), enabled: true, preset, tools, policy: {} });
      toast.success(`${base.name} connected with ${tools.length} tool${tools.length === 1 ? "" : "s"}. The AI will ask before using each one.`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border p-4">
      <h3 className="font-semibold">{preset === "github" ? "Connect GitHub" : "Add a connector"}</h3>
      {preset === "github" ? (
        <p className="text-sm text-muted-foreground">
          Paste a GitHub token. Make one at{" "}
          <a className="text-link underline underline-offset-4" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
            github.com/settings/personal-access-tokens
          </a>{" "}
          (read access to repositories, issues and pull requests is enough to start).
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Any MCP server works: paste its URL{isDesktop ? ", or run one on this computer with a command" : ""}.</p>
          {isDesktop && (
            <Select value={kind} onValueChange={(v) => setKind(v as "http" | "stdio")}>
              <SelectTrigger aria-label="Connector type" className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="http">Server URL</SelectItem>
                <SelectItem value="stdio">Command on this computer</SelectItem>
              </SelectContent>
            </Select>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="mcp-name">Name</Label>
            <Input id="mcp-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: My notes" />
          </div>
          {kind === "http" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="mcp-url">Server URL</Label>
              <Input id="mcp-url" required inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => url.trim() && setUrl(withScheme(url))} placeholder="https://example.com/mcp" />
            </div>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor="mcp-cmd">Command</Label>
              <Input id="mcp-cmd" required value={command} onChange={(e) => setCommand(e.target.value)} placeholder="npx -y @modelcontextprotocol/server-filesystem C:\Users\me\Documents" />
            </div>
          )}
        </>
      )}
      {kind === "http" && (
        <div className="grid gap-1.5">
          <Label htmlFor="mcp-token">{preset === "github" ? "GitHub token" : "Access token (optional)"}</Label>
          <Input id="mcp-token" type="password" autoComplete="off" required={preset === "github"} value={token} onChange={(e) => setToken(e.target.value)} placeholder={preset === "github" ? "github_pat_…" : "Sent as a Bearer token"} />
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} {busy ? "Connecting…" : "Connect"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** "example.com/mcp" works too: a server address typed without https:// gets it, like in a browser's address bar. */
const withScheme = (u: string) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(u.trim()) ? u.trim() : `https://${u.trim()}`);

function ConnectorCard({ s }: { s: McpServer }) {
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try {
      const tools = await fetchTools({ ...s, accessToken: s.oauth?.tokens?.access_token } as McpServer);
      patch(s.id, { tools });
      toast.success(`${s.name} works: ${tools.length} tool${tools.length === 1 ? "" : "s"} ready.`);
    } catch (e) {
      toast.error(e instanceof NeedsSignIn ? `${s.name} needs you to sign in again. Click Reconnect, or remove it and connect it once more.` : `${s.name} isn't answering: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="grid gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        {s.kind === "http" && s.url ? <SiteIcon url={s.url} /> : <Plug className="size-4" />}
        <span className="font-medium">{s.name}</span>
        <Badge variant="secondary">{count(s.tools.length, "tool")}</Badge>
        {s.oauth && (
          <Button size="xs" variant="outline" onClick={() => beginMcpSignIn({ id: s.id, name: s.name, url: s.url! }, s.oauth).catch((e: Error) => toast.error(e.message))}>
            Reconnect
          </Button>
        )}
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{s.kind === "http" ? s.url : [s.command, ...(s.args ?? [])].join(" ")}</span>
        <label className="flex items-center gap-2 text-sm">
          On <Switch checked={s.enabled} onCheckedChange={(v) => patch(s.id, { enabled: v })} aria-label={`Use ${s.name} in chats`} />
        </label>
        <Button variant="ghost" size="xs" aria-label={`Check ${s.name}`} title="Check that it works and refresh its tools" onClick={refresh} disabled={busy}>
          <RefreshCw className={busy ? "animate-spin" : ""} /> Check
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${s.name}`} onClick={() => {
          const at = (getState().mcpServers ?? []).findIndex((x) => x.id === s.id);
          update((st) => ({ ...st, mcpServers: (st.mcpServers ?? []).filter((x) => x.id !== s.id) }));
          // A connector can carry a sign-in that takes a while to set up again, so offer Undo.
          toast(`Removed ${s.name}.`, {
            action: {
              label: "Undo",
              onClick: () =>
                update((st) => {
                  const list = st.mcpServers ?? [];
                  if (list.some((x) => x.id === s.id)) return st;
                  return { ...st, mcpServers: [...list.slice(0, Math.max(0, at)), s, ...list.slice(Math.max(0, at))] };
                }),
            },
          });
        }}>
          <Trash2 />
        </Button>
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-muted-foreground">Tools ({s.tools.filter((t) => s.policy[t.name] !== "never").length} of {s.tools.length} on)</summary>
        <ul className="mt-2 grid max-h-80 gap-1 overflow-y-auto">
          {s.tools.map((t) => (
            <li key={t.name} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate" title={t.description}>
                {t.name}
              </span>
              <Select value={s.policy[t.name] ?? "ask"} onValueChange={(v) => patch(s.id, { policy: { ...s.policy, [t.name]: v as McpServer["policy"][string] } })}>
                <SelectTrigger size="sm" aria-label={`Permission for ${t.name}`} className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ask">Ask every time</SelectItem>
                  <SelectItem value="always">Always allow</SelectItem>
                  <SelectItem value="never">Never</SelectItem>
                </SelectContent>
              </Select>
            </li>
          ))}
        </ul>
      </details>
      {s.kind === "http" && !s.oauth && <NewToken s={s} />}
    </li>
  );
}

/** Swap in a new access token (say the old one expired) without removing the connector and losing its permissions. */
function NewToken({ s }: { s: McpServer }) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = token.trim();
    if (!next) return;
    setBusy(true);
    try {
      // Check the new token first, so a typo doesn't replace one that works.
      const tools = await fetchTools({ ...s, token: next });
      patch(s.id, { token: next, tools });
      setToken("");
      toast.success(`New token saved. ${s.name} works: ${tools.length} tool${tools.length === 1 ? "" : "s"} ready.`);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      toast.error(`${s.name} didn't accept that token, so the old one is kept.${why ? ` ${why}` : ""}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <details>
      <summary className="cursor-pointer text-sm text-muted-foreground">Access token</summary>
      <form onSubmit={save} className="mt-2 flex flex-wrap items-center gap-2">
        <Input
          type="password"
          aria-label={`New access token for ${s.name}`}
          placeholder={s.token ? "Paste a new token to replace the current one" : "Paste a token"}
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          className="min-w-0 flex-1"
        />
        <Button type="submit" size="sm" variant="outline" disabled={busy || !token.trim()}>
          {busy && <Loader2 className="animate-spin" />} Save token
        </Button>
      </form>
    </details>
  );
}

// Official MCP servers that let any app sign in (dynamic client registration, checked on each address in December 2026),
// so they work with one click. open: no sign-in needed, it connects straight away.
type Preset = { name: string; url: string; what: string; open?: boolean };
const SIGN_IN_PRESETS: { id: string; title: string; first: number; list: Preset[] }[] = [
  {
    id: "business",
    title: "For your business",
    first: 8,
    list: [
      { name: "Notion", url: "https://mcp.notion.com/mcp", what: "Pages and databases" },
      { name: "Dropbox", url: "https://mcp.dropbox.com/mcp", what: "Files" },
      { name: "Calendly", url: "https://mcp.calendly.com", what: "Bookings" },
      { name: "PayPal", url: "https://mcp.paypal.com/mcp", what: "Invoices and payments" },
      { name: "Stripe", url: "https://mcp.stripe.com", what: "Payments and customers" },
      { name: "Square", url: "https://mcp.squareup.com/sse", what: "Sales and orders" },
      { name: "Mailchimp", url: "https://mcp.mailchimp.com/mcp", what: "Newsletters" },
      { name: "Canva", url: "https://mcp.canva.com/mcp", what: "Designs" },
      { name: "Todoist", url: "https://ai.todoist.net/mcp", what: "To-do lists" },
      { name: "Asana", url: "https://mcp.asana.com/sse", what: "Tasks and projects" },
      { name: "ClickUp", url: "https://mcp.clickup.com/mcp", what: "Tasks and docs" },
      { name: "monday.com", url: "https://mcp.monday.com/mcp", what: "Boards and items" },
      { name: "Airtable", url: "https://mcp.airtable.com/mcp", what: "Bases and records" },
      { name: "Attio", url: "https://mcp.attio.com/mcp", what: "Customers and deals" },
      { name: "Close", url: "https://mcp.close.com/mcp", what: "Leads and sales calls" },
      { name: "Intercom", url: "https://mcp.intercom.com/mcp", what: "Customer conversations" },
      { name: "Klaviyo", url: "https://mcp.klaviyo.com/mcp", what: "Store emails and texts" },
      { name: "Typeform", url: "https://api.typeform.com/mcp", what: "Forms and answers" },
      { name: "Jotform", url: "https://mcp.jotform.com", what: "Forms and answers" },
      { name: "Fireflies", url: "https://api.fireflies.ai/mcp", what: "Meeting recordings" },
      { name: "Granola", url: "https://mcp.granola.ai/mcp", what: "Meeting notes" },
      { name: "Gusto", url: "https://mcp.api.gusto.com/anthropic", what: "Payroll and team" },
      { name: "Mercury", url: "https://mcp.mercury.com/mcp", what: "Bank balances and payments" },
      { name: "Wix", url: "https://mcp.wix.com/sse", what: "Sites and stores" },
      { name: "Miro", url: "https://mcp.miro.com/", what: "Boards" },
      { name: "Zapier", url: "https://mcp.zapier.com/api/mcp/mcp", what: "Thousands of apps via Zapier" },
    ],
  },
  {
    id: "building",
    title: "For building software",
    first: 8,
    list: [
      { name: "Context7", url: "https://mcp.context7.com/mcp", what: "Up-to-date library docs for coding", open: true },
      { name: "Hugging Face", url: "https://huggingface.co/mcp", what: "Models, datasets and Spaces", open: true },
      { name: "Figma", url: "https://mcp.figma.com/mcp", what: "Designs to code" },
      { name: "Linear", url: "https://mcp.linear.app/mcp", what: "Issues and projects" },
      { name: "Jira & Confluence", url: "https://mcp.atlassian.com/v1/mcp", what: "Atlassian work items and docs" },
      { name: "Sentry", url: "https://mcp.sentry.dev/mcp", what: "Errors and issues" },
      { name: "Vercel", url: "https://mcp.vercel.com", what: "Projects and deployments" },
      { name: "Supabase", url: "https://mcp.supabase.com/mcp", what: "Databases and projects" },
      { name: "Neon", url: "https://mcp.neon.tech/mcp", what: "Postgres databases" },
      { name: "Prisma", url: "https://mcp.prisma.io/mcp", what: "Prisma Postgres databases" },
      { name: "Netlify", url: "https://netlify-mcp.netlify.app/mcp", what: "Sites and deploys" },
      { name: "Cloudflare", url: "https://mcp.cloudflare.com/sse", what: "Workers, DNS and more" },
      { name: "Webflow", url: "https://mcp.webflow.com/sse", what: "Sites and CMS" },
      { name: "PostHog", url: "https://mcp.posthog.com/mcp", what: "Product analytics" },
    ],
  },
];

function SignInGallery({ have }: { have: McpServer[] }) {
  const [busy, setBusy] = useState<string>();
  const [open, setOpen] = useState<string[]>([]);
  const connect = async (p: Preset) => {
    setBusy(p.url);
    try {
      if (p.open) {
        const base = { id: crypto.randomUUID(), name: p.name, kind: "http" as const, url: p.url };
        const tools = await fetchTools(base);
        save({ ...base, enabled: true, tools, policy: {} });
        toast.success(`${p.name} connected with ${tools.length} tool${tools.length === 1 ? "" : "s"}.`);
        return;
      }
      await beginMcpSignIn({ id: crypto.randomUUID(), name: p.name, url: p.url });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <section aria-label="One-click connections" className="grid gap-6">
      {SIGN_IN_PRESETS.map((g) => {
        const missing = g.list.filter((p) => !have.some((h) => h.url === p.url));
        const shown = open.includes(g.id) ? missing : missing.slice(0, g.first);
        if (!missing.length) return null;
        return (
          <div key={g.id} className="grid gap-2">
            <h3 className="text-sm font-medium">{g.title}</h3>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {shown.map((p) => (
                <li key={p.url}>
                  <button
                    disabled={!!busy}
                    onClick={() => void connect(p)}
                    className="flex h-full w-full flex-col items-start gap-0.5 rounded-xl border p-3 text-left text-sm hover:border-primary disabled:opacity-60"
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      {busy === p.url ? <Loader2 className="size-3.5 animate-spin" /> : <SiteIcon url={p.url} />} {p.name}
                    </span>
                    <span className="text-xs text-muted-foreground">{p.what}</span>
                  </button>
                </li>
              ))}
            </ul>
            {shown.length < missing.length && (
              <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setOpen((o) => [...o, g.id])}>
                Show {missing.length - shown.length} more
              </Button>
            )}
          </div>
        );
      })}
      <p className="text-xs text-muted-foreground">You sign in on the service&apos;s own page. Stjarna never sees your password. The AI asks before it uses a tool, unless you turn that off for the tool.</p>
    </section>
  );
}

/** The service's own site icon, from its domain (a public favicon service; only the domain is sent). */
function SiteIcon({ url }: { url: string }) {
  const host = new URL(url).hostname.split(".").slice(-2).join(".");
  // eslint-disable-next-line @next/next/no-img-element -- a 16px favicon, next/image adds nothing
  return <img src={`https://icons.duckduckgo.com/ip3/${host}.ico`} alt="" width={16} height={16} className="size-4 shrink-0 rounded-sm" loading="lazy" />;
}

const openOrbit = (pane: "mail" | "calendar") => {
  openInAgent({ pane });
  window.dispatchEvent(new Event(OPEN_HUB_EVENT));
};

export function Connections() {
  const servers = useStore((s) => s.mcpServers) ?? [];
  const [adding, setAdding] = useState<"custom" | "github">();
  const github = servers.find((s) => s.preset === "github");

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-4xl gap-6 px-4 py-6">
        <section aria-labelledby="conn-h" className="grid gap-2">
          <h2 id="conn-h" className="text-lg font-semibold">Connections</h2>
          <p className="text-sm text-muted-foreground">
            Connected services give the AI tools it can use in any chat. You decide per tool whether it must ask first. Connectors use MCP, the open standard, so any MCP
            server works.
          </p>
          <div className="flex flex-wrap gap-2">
            {!github && (
              <Button onClick={() => setAdding("github")}>
                <Plug /> Connect GitHub
              </Button>
            )}
            <Button variant="outline" onClick={() => setAdding("custom")}>
              <Plus /> Add a connector
            </Button>
            <Button variant="ghost" asChild>
              <a href="https://modelcontextprotocol.io/examples" target="_blank" rel="noreferrer">
                Find MCP servers <ExternalLink />
              </a>
            </Button>
          </div>
        </section>
        <section aria-labelledby="mine-h" className="flex flex-wrap items-center gap-2 rounded-xl border p-4">
          <div className="min-w-0 flex-1 basis-72">
            <h3 id="mine-h" className="text-sm font-medium">Your email and calendar</h3>
            <p className="text-sm text-muted-foreground">Gmail, iCloud, Yahoo and work mail. Google, Outlook and Apple calendars. They live in Orbit.</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => openOrbit("mail")}>
            Email
          </Button>
          <Button size="sm" variant="outline" onClick={() => openOrbit("calendar")}>
            Calendar
          </Button>
        </section>
        {adding && <AddConnector key={adding} preset={adding === "github" ? "github" : undefined} onDone={() => setAdding(undefined)} />}
        <SignInGallery have={servers} />
        <SearchKeySection />
        <AccountCards />
        <XCard />
        {github?.token && <GitHubDashboard token={github.token} />}
        {servers.length > 0 && (
          <ul className="grid gap-3" aria-label="Your connectors">
            {servers.map((s) => (
              <ConnectorCard key={s.id} s={s} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
