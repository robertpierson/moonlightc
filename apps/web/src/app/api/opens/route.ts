import { accountsEnabled, serverSupabase } from "@/lib/supabase/server";

// How many people opened a shared link. Only the browser that made the link (it holds the token) can ask.
export async function POST(req: Request) {
  if (!accountsEnabled) return Response.json({ error: "Not set up." }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { kind?: unknown; id?: unknown; token?: unknown };
  const kind = b.kind === "answer" || b.kind === "kit" || b.kind === "class" ? b.kind : undefined;
  const id = typeof b.id === "string" && /^[A-Za-z0-9_-]{16,32}$/.test(b.id) ? b.id : undefined;
  const token = typeof b.token === "string" && b.token.length >= 16 && b.token.length <= 100 ? b.token : undefined;
  if (!kind || !id || !token) return Response.json({ error: "Bad request." }, { status: 400 });
  const sb = await serverSupabase();
  const { data, error } = await sb.rpc("share_opens", { p_kind: kind, p_id: id, p_token: token });
  if (error) return Response.json({ error: "Couldn't read it." }, { status: 500 });
  if (typeof data !== "number") return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ opens: data });
}
