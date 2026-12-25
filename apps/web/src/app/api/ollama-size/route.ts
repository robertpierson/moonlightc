import { parseOllamaName } from "../../../lib/ollama-name";

// How big an Ollama model is before downloading it: the sum of its layers in the registry manifest.
// Only Ollama's own registry and Hugging Face are asked, never an address someone typed.
export async function GET(req: Request) {
  const n = parseOllamaName(new URL(req.url).searchParams.get("name") ?? "");
  if (!n) return Response.json({ error: "That isn't an Ollama model name." }, { status: 400 });
  try {
    const res = await fetch(`https://${n.host}/v2/${n.path}/manifests/${encodeURIComponent(n.tag)}`, {
      headers: { accept: "application/vnd.docker.distribution.manifest.v2+json" },
      signal: AbortSignal.timeout(10_000),
      redirect: "follow",
    });
    if (res.status === 404 || res.status === 401) return Response.json({ name: n.name, found: false });
    if (!res.ok) return Response.json({ name: n.name, found: true });
    const m = (await res.json()) as { layers?: { size?: number }[]; config?: { size?: number } };
    const size = (m.layers ?? []).reduce((t, l) => t + (Number(l.size) || 0), 0) + (Number(m.config?.size) || 0);
    return Response.json({ name: n.name, found: true, size: size || undefined });
  } catch {
    return Response.json({ name: n.name, found: true });
  }
}
