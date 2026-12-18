import { accountsEnabled, serverSupabase } from "@/lib/supabase/server";

const ID = /^[A-Za-z0-9_-]{16,32}$/;

/** A shared study kit: its name, one line about it and its instructions. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!accountsEnabled || !ID.test(id)) return Response.json(null, { status: 404 });
  const sb = await serverSupabase();
  const { data } = await sb.rpc("get_shared_kit", { p_kit: id });
  return data ? Response.json(data) : Response.json(null, { status: 404 });
}

/** Stop sharing: needs the secret token the browser that made the link kept. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { token } = (await req.json().catch(() => ({}))) as { token?: unknown };
  if (!accountsEnabled || !ID.test(id) || typeof token !== "string") return Response.json({ ok: false }, { status: 400 });
  const sb = await serverSupabase();
  const { data } = await sb.rpc("unshare_kit", { p_kit: id, p_token: token });
  return Response.json({ ok: data === true }, { status: data === true ? 200 : 404 });
}
