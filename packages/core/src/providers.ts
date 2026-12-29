import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createAzure } from "@ai-sdk/azure";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

type Kind = "anthropic" | "google" | "openai" | "compat" | "media" | "azure" | "bedrock";

export interface ProviderDef {
  id: string;
  name: string;
  kind: Kind;
  /** Where the user creates a key. */
  keyUrl: string;
  /** Chat base URL for OpenAI-compatible providers. */
  baseURL?: string;
  /** Model list URL when it differs from `${baseURL}/models`. */
  modelsURL?: string;
  /** Runs on the user's computer; only offered in the desktop app. */
  local?: boolean;
  /** Images/video/audio only (Creative Studio), no chat models. */
  media?: boolean;
  /** Added by the app itself (never offered in "add a key"). */
  hidden?: boolean;
  /**
   * The company has an official free plan, so its key can join "Free": "all" when every model is on the free plan,
   * "tagged" when only models marked free are (OpenRouter's ":free" ids). A key with billing turned on can still cost.
   */
  free?: "all" | "tagged";
  /** For "tagged": which model ids are on the free plan (default: OpenRouter-style ":free" ids). */
  freeModels?: RegExp;
}

// Tests point OpenRouter at a local fake; never set in production.
export const OPENROUTER = (typeof process !== "undefined" && process.env.MOONC_TEST_OPENROUTER) || "https://openrouter.ai";

export const PROVIDERS: ProviderDef[] = [
  { id: "anthropic", name: "Anthropic", kind: "anthropic", keyUrl: "https://console.anthropic.com/settings/keys" },
  { id: "openai", name: "OpenAI", kind: "openai", keyUrl: "https://platform.openai.com/api-keys" },
  { id: "google", name: "Google Gemini", kind: "google", keyUrl: "https://aistudio.google.com/app/apikey", free: "all" },
  { id: "openrouter", name: "OpenRouter", kind: "compat", baseURL: `${OPENROUTER}/api/v1`, keyUrl: "https://openrouter.ai/settings/keys", free: "tagged" },
  { id: "xai", name: "xAI (Grok)", kind: "compat", baseURL: "https://api.x.ai/v1", keyUrl: "https://console.x.ai" },
  { id: "mistral", name: "Mistral", kind: "compat", baseURL: "https://api.mistral.ai/v1", keyUrl: "https://console.mistral.ai/api-keys", free: "all" },
  { id: "deepseek", name: "DeepSeek", kind: "compat", baseURL: "https://api.deepseek.com", keyUrl: "https://platform.deepseek.com/api_keys" },
  { id: "groq", name: "Groq", kind: "compat", baseURL: "https://api.groq.com/openai/v1", keyUrl: "https://console.groq.com/keys", free: "all" },
  { id: "cerebras", name: "Cerebras", kind: "compat", baseURL: "https://api.cerebras.ai/v1", keyUrl: "https://cloud.cerebras.ai", free: "all" },
  { id: "nvidia", name: "NVIDIA", kind: "compat", baseURL: "https://integrate.api.nvidia.com/v1", keyUrl: "https://build.nvidia.com/settings/api-keys", free: "all" },
  { id: "zai", name: "Z.ai (GLM)", kind: "compat", baseURL: "https://api.z.ai/api/paas/v4", keyUrl: "https://z.ai/manage-apikey/apikey-list", free: "tagged", freeModels: /-flash$/i },
  { id: "ollama-cloud", name: "Ollama Cloud", kind: "compat", baseURL: "https://ollama.com/v1", keyUrl: "https://ollama.com/settings/keys", free: "all" },
  { id: "sealion", name: "SEA-LION", kind: "compat", baseURL: "https://api.sea-lion.ai/v1", keyUrl: "https://sea-lion.ai", free: "all" },
  { id: "longcat", name: "LongCat", kind: "compat", baseURL: "https://api.longcat.chat/openai/v1", keyUrl: "https://longcat.chat/platform", free: "all" },
  { id: "together", name: "Together AI", kind: "compat", baseURL: "https://api.together.xyz/v1", keyUrl: "https://api.together.ai/settings/api-keys" },
  { id: "perplexity", name: "Perplexity", kind: "compat", baseURL: "https://api.perplexity.ai", modelsURL: "https://api.perplexity.ai/v1/models", keyUrl: "https://www.perplexity.ai/account/api/keys" },
  { id: "cohere", name: "Cohere", kind: "compat", baseURL: "https://api.cohere.ai/compatibility/v1", keyUrl: "https://dashboard.cohere.com/api-keys", free: "all" },
  { id: "azure", name: "Azure OpenAI", kind: "azure", keyUrl: "https://portal.azure.com/#view/Microsoft_Azure_ProjectOxford/CognitiveServicesHub/~/OpenAI" },
  { id: "bedrock", name: "AWS Bedrock", kind: "bedrock", keyUrl: "https://console.aws.amazon.com/bedrock/home#/api-keys" },
  { id: "ollama", name: "Ollama (on this computer)", kind: "compat", baseURL: "http://127.0.0.1:11434/v1", keyUrl: "", local: true },
  // MoonlightC's own engine for models on this PC (llama.cpp, desktop app; see apps/desktop/src/engine.mjs).
  { id: "engine", name: "On this PC (MoonlightC)", kind: "compat", baseURL: "http://127.0.0.1:39391/v1", keyUrl: "", local: true, hidden: true },
  { id: "custom", name: "Custom (OpenAI-compatible URL)", kind: "compat", keyUrl: "" },
  // Local models on your home PC, reached through its remote connection (see apps/web/src/lib/home-pc.ts).
  { id: "home-pc", name: "Your home PC", kind: "compat", keyUrl: "", hidden: true },
  // A small model running inside the browser (WebGPU), no key needed (see apps/web/src/lib/on-device.ts).
  { id: "browser", name: "On this device", kind: "compat", keyUrl: "", hidden: true },
  // The Claude Code CLI signed in on this PC (desktop app; see apps/web/src/lib/claude-code.ts).
  { id: "claude-code", name: "Claude Code", kind: "compat", keyUrl: "", hidden: true, local: true },
  { id: "fal", name: "fal (images, video, audio)", kind: "media", media: true, keyUrl: "https://fal.ai/dashboard/keys" },
  { id: "replicate", name: "Replicate (images, video)", kind: "media", media: true, keyUrl: "https://replicate.com/account/api-tokens" },
  { id: "elevenlabs", name: "ElevenLabs (voices)", kind: "media", media: true, keyUrl: "https://elevenlabs.io/app/settings/api-keys" },
];

export function getProvider(id: string): ProviderDef {
  const p = PROVIDERS.find((x) => x.id === id);
  if (!p) throw new ProviderError(`Unknown provider "${id}".`);
  return p;
}

/** What a user saved: which provider, their key, and (for custom) the base URL. */
export interface Connection {
  providerId: string;
  apiKey: string;
  baseURL?: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  contextLength?: number;
  /** USD per 1M tokens, only when the provider publishes it. */
  pricing?: { input: number; output: number };
}

export class ProviderError extends Error {}

function resolveBaseURL(p: ProviderDef, c: Connection): string {
  const url = (p.id === "custom" ? c.baseURL : p.baseURL)?.replace(/\/+$/, "");
  if (!url) throw new ProviderError("Enter the base URL of your OpenAI-compatible server (for example http://localhost:1234/v1).");
  return url;
}

// ponytail: name heuristic to hide non-chat models from OpenAI-style lists; refine per provider if users report misses.
const NON_CHAT = /embed|tts|whisper|dall-e|moderation|transcribe|rerank|image|audio|realtime|speech|sora|guard/i;

/** Fetch the live model list. Doubles as key validation: it throws a human-readable error on a bad key. */
/** Azure: the resource endpoint, e.g. https://my-resource.openai.azure.com */
export function azureEndpoint(c: Connection) {
  const u = c.baseURL?.trim().replace(/\/+$/, "").replace(/\/openai(\/v1)?$/, "");
  if (!u || !/^https:\/\/[a-z0-9-]+\.(openai\.azure\.com|cognitiveservices\.azure\.com|services\.ai\.azure\.com)$/i.test(u)) {
    throw new ProviderError("Enter your Azure OpenAI endpoint, like https://my-resource.openai.azure.com (Azure portal > your resource > Keys and Endpoint).");
  }
  return u;
}

/** Bedrock: the AWS region, e.g. us-east-1 */
export function bedrockRegion(c: Connection) {
  const r = c.baseURL?.trim();
  if (!r || !/^[a-z]{2}(-gov)?-[a-z]+-\d$/.test(r)) throw new ProviderError("Enter the AWS region where you use Bedrock, like us-east-1.");
  return r;
}

async function listAzure(c: Connection, fetchFn: typeof fetch): Promise<ModelInfo[]> {
  const base = azureEndpoint(c);
  const get = async (url: string) => {
    let res: Response;
    try {
      res = await fetchFn(url, { headers: { "api-key": c.apiKey } });
    } catch {
      throw new ProviderError("Couldn't reach your Azure resource. Check the endpoint address.");
    }
    if (res.status === 401 || res.status === 403) throw new ProviderError("Azure rejected this key. Copy Key 1 from your resource's Keys and Endpoint page.");
    return res.ok ? ((await res.json()) as { data?: { id: string; model?: string }[] }) : undefined;
  };
  // Deployments are what you actually call; fall back to the resource's model list.
  const deps = await get(`${base}/openai/deployments?api-version=2022-12-01`);
  if (deps?.data?.length) return deps.data.map((d) => ({ id: d.id, name: d.model ? `${d.id} (${d.model})` : d.id }));
  const models = await get(`${base}/openai/v1/models`);
  if (!models) throw new ProviderError("Azure returned an error. Check the endpoint and try again.");
  return (models.data ?? []).filter((m) => !NON_CHAT.test(m.id)).map((m) => ({ id: m.id, name: m.id }));
}

async function listBedrock(c: Connection, fetchFn: typeof fetch): Promise<ModelInfo[]> {
  const region = bedrockRegion(c);
  const get = async (path: string) => {
    let res: Response;
    try {
      res = await fetchFn(`https://bedrock.${region}.amazonaws.com${path}`, { headers: { authorization: `Bearer ${c.apiKey}` } });
    } catch {
      throw new ProviderError("Couldn't reach AWS Bedrock. Check your internet connection and the region.");
    }
    if (res.status === 401 || res.status === 403) throw new ProviderError("AWS rejected this Bedrock API key, or it can't list models in that region.");
    if (!res.ok) throw new ProviderError(`AWS Bedrock returned an error (${res.status}).`);
    return res.json();
  };
  const [fm, ip] = await Promise.all([
    get("/foundation-models?byOutputModality=TEXT&byInferenceType=ON_DEMAND") as Promise<{ modelSummaries?: { modelId: string; modelName: string; providerName: string }[] }>,
    (get("/inference-profiles?maxResults=1000") as Promise<{ inferenceProfileSummaries?: { inferenceProfileId: string; inferenceProfileName: string }[] }>).catch(() => ({ inferenceProfileSummaries: [] })),
  ]);
  return [
    ...(ip.inferenceProfileSummaries ?? []).map((p) => ({ id: p.inferenceProfileId, name: p.inferenceProfileName })),
    ...(fm.modelSummaries ?? []).map((m) => ({ id: m.modelId, name: `${m.providerName} ${m.modelName}` })),
  ];
}

export async function listModels(c: Connection, fetchFn: typeof fetch = fetch): Promise<ModelInfo[]> {
  const p = getProvider(c.providerId);
  if (p.media) throw new ProviderError(`${p.name} is for the Creative Studio, not chat.`);
  if (p.kind === "azure") return listAzure(c, fetchFn);
  if (p.kind === "bedrock") return listBedrock(c, fetchFn);
  let url: string;
  const headers: Record<string, string> = {};
  if (p.kind === "anthropic") {
    url = "https://api.anthropic.com/v1/models?limit=1000";
    headers["x-api-key"] = c.apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (p.kind === "google") {
    url = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000";
    headers["x-goog-api-key"] = c.apiKey;
  } else {
    url = p.modelsURL ?? `${p.kind === "openai" ? "https://api.openai.com/v1" : resolveBaseURL(p, c)}/models`;
    if (c.apiKey) headers.authorization = `Bearer ${c.apiKey}`;
  }

  let res: Response;
  try {
    res = await fetchFn(url, { headers });
  } catch {
    throw new ProviderError(`Couldn't reach ${p.name}. Check your internet connection${p.id === "custom" ? " and the server URL" : ""}, then try again.`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new ProviderError(`${p.name} rejected this key. Copy a fresh key${p.keyUrl ? ` from ${p.keyUrl}` : ""} and paste it again.`);
  }
  if (!res.ok) throw new ProviderError(`${p.name} returned an error (${res.status}). Try again in a minute.`);

  const body = (await res.json()) as Record<string, unknown>;
  return parseModels(p, body);
}

export function parseModels(p: ProviderDef, body: unknown): ModelInfo[] {
  const b = body as Record<string, unknown>;
  if (p.kind === "anthropic") {
    return (b.data as { id: string; display_name?: string }[]).map((m) => ({ id: m.id, name: m.display_name ?? m.id }));
  }
  if (p.kind === "google") {
    return (b.models as { name: string; displayName?: string; inputTokenLimit?: number; supportedGenerationMethods?: string[] }[])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => ({ id: m.name.replace(/^models\//, ""), name: m.displayName ?? m.name, contextLength: m.inputTokenLimit }));
  }
  // OpenAI-style: { data: [...] }; Together returns a bare array.
  const list = (Array.isArray(body) ? body : (b.data ?? b.models ?? [])) as {
    id: string;
    name?: string;
    context_length?: number;
    pricing?: { prompt?: string; completion?: string };
  }[];
  return list
    .filter((m) => typeof m.id === "string" && !NON_CHAT.test(m.id))
    .map((m) => {
      const input = Number(m.pricing?.prompt);
      const output = Number(m.pricing?.completion);
      return {
        id: m.id,
        name: m.name ?? m.id,
        contextLength: m.context_length,
        pricing: Number.isFinite(input) && Number.isFinite(output) && m.pricing ? { input: input * 1e6, output: output * 1e6 } : undefined,
      };
    })
    .sort((a, b2) => a.name.localeCompare(b2.name));
}

/** Build an AI SDK model for streamText. Call only server-side (web proxy) or in the desktop main process. */
export function languageModel(c: Connection, modelId: string): LanguageModel {
  const p = getProvider(c.providerId);
  switch (p.kind) {
    case "anthropic":
      return createAnthropic({ apiKey: c.apiKey })(modelId);
    case "google":
      return createGoogleGenerativeAI({ apiKey: c.apiKey })(modelId);
    case "openai":
      return createOpenAI({ apiKey: c.apiKey })(modelId);
    case "media":
      throw new ProviderError(`${p.name} is for the Creative Studio, not chat.`);
    case "azure":
      return createAzure({ baseURL: `${azureEndpoint(c)}/openai`, apiKey: c.apiKey })(modelId);
    case "bedrock":
      return createAmazonBedrock({ region: bedrockRegion(c), apiKey: c.apiKey })(modelId);
    case "compat":
      return createOpenAICompatible({
        name: p.id,
        baseURL: resolveBaseURL(p, c),
        apiKey: c.apiKey || undefined,
        includeUsage: true,
        headers: p.id === "openrouter" ? { "HTTP-Referer": "https://moonlightc.netlify.app", "X-Title": "MoonlightC" } : undefined,
      })(modelId);
  }
}

/** Estimated USD cost of a message, when pricing is known. */
export function estimateCost(m: ModelInfo, inputTokens: number, outputTokens: number): number | undefined {
  if (!m.pricing) return undefined;
  return (inputTokens * m.pricing.input + outputTokens * m.pricing.output) / 1e6;
}

// Fixed, long-lived Whisper ids (not "latest" aliases). Only OpenAI and Groq offer Whisper over the API.
const WHISPER: Record<string, { baseURL: string; model: string }> = {
  openai: { baseURL: "https://api.openai.com/v1", model: "whisper-1" },
  groq: { baseURL: "https://api.groq.com/openai/v1", model: "whisper-large-v3-turbo" },
};

export const canTranscribe = (providerId: string) => providerId in WHISPER;

export function transcriptionModel(c: Connection) {
  const w = WHISPER[c.providerId];
  if (!w) throw new ProviderError("Voice typing needs an OpenAI or Groq key.");
  return createOpenAI({ apiKey: c.apiKey, baseURL: w.baseURL }).transcription(w.model);
}
