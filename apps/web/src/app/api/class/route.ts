import { accountsEnabled, serverSupabase } from "@/lib/supabase/server";
import { readyKit } from "@/lib/kit-data";

// Make a class link: a class name and the study kits a teacher picked. Signed in or not. Like other shared links, the
// browser sends a random id of its own (for the rate limit) and a secret token it keeps (to see opens or delete it).

const ID = /^[A-Za-z0-9_-]{16,40}$/;
const randomId = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");

export async function POST(req: Request) {
  if (!accountsEnabled) return Response.json({ error: "Sharing isn't set up on this server." }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const name = str(b.name).replace(/\s+/g, " ").trim().slice(0, 80);
  const kits = [...new Set(Array.isArray(b.kits) ? b.kits.filter((k): k is string => typeof k === "string" && !!readyKit(k)) : [])].slice(0, 10);
  const browser = str(b.browser);
  const token = str(b.token);
  if (!ID.test(browser) || token.length < 16 || token.length > 100) return Response.json({ error: "Couldn't make the link. Try again." }, { status: 400 });
  if (!name || !kits.length) return Response.json({ error: "Give the class a name and pick at least one kit." }, { status: 400 });
  const id = randomId();
  const sb = await serverSupabase();
  const { error } = await sb.rpc("share_class", { p_class: id, p_name: name, p_kits: kits, p_browser: browser, p_token: token });
  if (error) {
    if (/slow down/.test(error.message)) return Response.json({ error: "You've made a lot of links in the last hour. Try again a bit later." }, { status: 429 });
    if (/busy/.test(error.message)) return Response.json({ error: "Sharing is busy right now. Try again in a minute." }, { status: 503 });
    return Response.json({ error: "Couldn't make the link. Try again." }, { status: 500 });
  }
  return Response.json({ id });
}
