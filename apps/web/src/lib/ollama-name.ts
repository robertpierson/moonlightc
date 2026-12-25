// Ollama model names, as people type or paste them: "qwen3.5:9b", "huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q4_K_M",
// "hf.co/unsloth/SmolLM2-135M-Instruct-GGUF:Q4_K_M" or an "ollama run …" / "ollama pull …" line.

export interface OllamaName {
  /** The name to give Ollama (what `ollama pull` takes). */
  name: string;
  /** Where its manifest lives (for the download size). */
  host: "registry.ollama.ai" | "hf.co";
  path: string;
  tag: string;
}

const PART = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Reads a typed model name; undefined when it can't be an Ollama model. */
export function parseOllamaName(input: string): OllamaName | undefined {
  let s = input.trim().replace(/^ollama\s+(run|pull)\s+/i, "").replace(/^https?:\/\//i, "");
  if (!s || /\s/.test(s)) return undefined;
  s = s.replace(/^huggingface\.co\//i, "hf.co/");
  const hf = /^hf\.co\//i.test(s);
  const rest = hf ? s.slice("hf.co/".length) : s;
  const colon = rest.lastIndexOf(":");
  const repo = colon > 0 ? rest.slice(0, colon) : rest;
  const tag = colon > 0 ? rest.slice(colon + 1) : "latest";
  if (!tag || !/^[A-Za-z0-9._-]+$/.test(tag)) return undefined;
  const parts = repo.split("/");
  if (parts.some((p) => !PART.test(p))) return undefined;
  if (hf) {
    if (parts.length !== 2) return undefined;
    return { name: `hf.co/${repo}:${tag}`, host: "hf.co", path: repo, tag };
  }
  if (parts.length > 2) return undefined;
  const path = parts.length === 1 ? `library/${repo}` : repo;
  return { name: `${repo}:${tag}`, host: "registry.ollama.ai", path, tag };
}

/** The same model, however it was written ("qwen3.5" is "qwen3.5:latest"; letter case doesn't matter). */
export function sameModel(a: string, b: string) {
  const norm = (x: string) => {
    const p = parseOllamaName(x);
    return (p?.name ?? x).toLowerCase();
  };
  return norm(a) === norm(b);
}

export function formatSize(bytes: number) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}
