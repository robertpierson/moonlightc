import { ImageResponse } from "next/og";

// The picture a shared answer shows in Discord, iMessage, X...: its question and the start of its answer.
export const alt = "An answer shared from MoonlightC";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

type Shared = { title?: string; messages?: { role: string; text: string; model?: string }[] };

// Markdown and code read badly in a picture: keep plain words.
const plain = (s: string) =>
  s
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+|^\s*[-*+]\s+|^\s*\d+\.\s+|^>\s?/gm, "")
    .replace(/[*_~]{1,3}/g, "")
    .replace(/\s+/g, " ")
    .trim();
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

async function load(id: string): Promise<Shared | null> {
  if (!URL || !KEY || !/^[A-Za-z0-9_-]{16,32}$/.test(id)) return null;
  const r = await fetch(`${URL}/rest/v1/rpc/get_shared_chat`, { method: "POST", headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" }, body: JSON.stringify({ share: id }) }).catch(() => undefined);
  return r?.ok ? ((await r.json()) as Shared | null) : null;
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await load(id);
  const question = cut(plain(d?.messages?.find((m) => m.role === "user")?.text ?? d?.title ?? "A shared answer"), 110);
  const models = (d?.messages ?? []).flatMap((m) => (m.role === "assistant" && m.model ? [cut(m.model, 28)] : []));
  // A Compare showdown names its models instead of quoting one answer.
  const answer = models.length >= 2 ? "" : cut(plain(d?.messages?.find((m) => m.role === "assistant")?.text ?? ""), 260);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: "56px 72px", background: "linear-gradient(180deg, #d5dbe5 0%, #e9ecf1 45%, #f7f8fa 100%)", fontFamily: "sans-serif", color: "#0e1628" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 28, fontWeight: 600 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: "linear-gradient(180deg,#25324f,#0f1626)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 24, height: 24, borderRadius: 12, background: "#e9ecf2", boxShadow: "inset -8px -4px 0 0 #1a2440" }} />
          </div>
          MoonlightC
        </div>
        <div style={{ marginTop: 40, fontSize: question.length > 60 ? 54 : 66, fontWeight: 600, letterSpacing: -2, lineHeight: 1.1, display: "flex" }}>{question}</div>
        {answer && <div style={{ marginTop: 28, fontSize: 30, lineHeight: 1.4, color: "#3d4659", display: "flex" }}>{answer}</div>}
        {models.length >= 2 && (
          <div style={{ marginTop: 36, display: "flex", alignItems: "center", gap: 18, fontSize: 32, fontWeight: 600 }}>
            {models.flatMap((m, i) => [
              ...(i ? [<div key={`v${i}`} style={{ display: "flex", color: "#6b4fd8", fontSize: 28 }}>vs</div>] : []),
              <div key={i} style={{ display: "flex", padding: "12px 22px", borderRadius: 16, background: "#ffffff", border: "2px solid #c9c2ef" }}>{m}</div>,
            ])}
          </div>
        )}
        <div style={{ marginTop: "auto", fontSize: 26, color: "#4a5368", display: "flex" }}>{models.length >= 2 ? "Which answer wins? Ask your own, free, no account." : "Ask your own question. Free, no account."}</div>
      </div>
    ),
    size,
  );
}
