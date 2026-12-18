import type { CSSProperties } from "react";

// Company marks from public/brands (Lobe Icons, MIT), by provider id. Others get their first letter.
const MARK: Record<string, string> = {
  anthropic: "anthropic",
  "claude-code": "claude",
  openai: "openai",
  google: "gemini",
  xai: "xai",
  mistral: "mistral",
  deepseek: "deepseek",
  groq: "groq",
  together: "together",
  perplexity: "perplexity",
  cohere: "cohere",
  openrouter: "openrouter",
  azure: "azure",
  bedrock: "bedrock",
  ollama: "ollama",
  "home-pc": "ollama",
  moonshot: "kimi",
  zhipu: "zhipu",
  qwen: "qwen",
};

/** A company's logo in the current text color (or its first letter if there's no logo). */
export function ProviderMark({ id, name, className = "size-4" }: { id: string; name?: string; className?: string }) {
  const icon = MARK[id];
  if (!icon)
    return (
      <span aria-hidden className={`inline-grid shrink-0 place-items-center rounded-sm bg-muted text-[0.6rem] font-semibold uppercase ${className}`}>
        {(name ?? id).charAt(0)}
      </span>
    );
  return <i aria-hidden className={`brand-mark shrink-0 ${className}`} style={{ "--m": `url(/brands/${icon}.svg)` } as CSSProperties} />;
}
