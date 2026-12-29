import { accountsEnabled, serverSupabase } from "@/lib/supabase/server";
import { placeOf } from "@/lib/place";
import { cleanProps, CONSENT_COUNTRIES, deviceOf } from "@/lib/track-server";

// Usage stats: event names and a few plain values (never messages, files or keys). Signed-in people only, plus
// anonymous download counts. Where the law needs it, nothing is counted without the person's yes.

const country = (req: Request) => placeOf(req.headers).country.toUpperCase() || null;

export async function GET(req: Request) {
  return Response.json({ consentNeeded: accountsEnabled && CONSENT_COUNTRIES.has(country(req) ?? "") });
}

export async function POST(req: Request) {
  if (!accountsEnabled) return new Response(null, { status: 204 });
  const body = (await req.json().catch(() => ({}))) as { name?: unknown; props?: unknown; surface?: unknown; consent?: unknown };
  const name = typeof body.name === "string" && /^[a-z0-9_.]{1,60}$/.test(body.name) ? body.name : undefined;
  if (!name) return Response.json({ error: "Bad event." }, { status: 400 });
  const where = country(req);
  if (CONSENT_COUNTRIES.has(where ?? "") && body.consent !== true) return new Response(null, { status: 204 });
  const surface = body.surface === "pwa" || body.surface === "desktop" ? body.surface : "web";
  const row = { name, props: cleanProps(body.props), country: where, surface, ...deviceOf(req.headers.get("user-agent") ?? "") };

  const sb = await serverSupabase();
  // The sharing loop and first messages are counted the same way for everyone, signed in or not: only the kind of
  // link, the link's id (to add one to its open count) or where the person first came from.
  if (name === "share.opened") {
    await sb.rpc("log_share_open", { p_kind: String(row.props.kind ?? ""), p_id: String(row.props.id ?? "") });
    return new Response(null, { status: 204 });
  }
  if (name === "share.asked") {
    await sb.rpc("log_share_ask", { p_kind: String(row.props.kind ?? "") });
    return new Response(null, { status: 204 });
  }
  if (name === "chat.first_message") {
    await sb.rpc("log_first_message", { p_source: String(row.props.source ?? "") });
    return new Response(null, { status: 204 });
  }
  const { data } = await sb.auth.getUser();
  if (data.user) {
    await sb.from("events").insert({ ...row, user_id: data.user.id });
    if (name === "session.start" && where) await sb.from("profiles").update({ country: where }).eq("id", data.user.id).is("country", null);
  } else if (name === "download") {
    await sb.rpc("log_download", { os: String(row.props.os ?? "") });
  } else if (name === "site.visit") {
    // Website visits from people who aren't signed in: only the page and where the visitor came from.
    await sb.rpc("log_visit", { page: String(row.props.page ?? ""), source: String(row.props.source ?? "") });
  }
  return new Response(null, { status: 204 });
}
