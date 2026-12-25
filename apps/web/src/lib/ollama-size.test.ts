import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/ollama-size/route";

const ask = (name: string) => GET(new Request(`http://x/api/ollama-size?name=${encodeURIComponent(name)}`)).then((r) => r.json());

describe("/api/ollama-size", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("adds up the layers of the model's manifest", async () => {
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      seen.push(url);
      return new Response(JSON.stringify({ config: { size: 500 }, layers: [{ size: 21_000_000_000 }, { size: 1500 }] }));
    });
    expect(await ask("huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q4_K_M")).toEqual({ name: "huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q4_K_M", found: true, size: 21_000_002_000 });
    expect(seen[0]).toBe("https://registry.ollama.ai/v2/huihui_ai/Qwen4-abliterated/manifests/35b-a3b-UD-Q4_K_M");
    await ask("hf.co/unsloth/SmolLM2-135M-Instruct-GGUF:Q4_K_M");
    expect(seen[1]).toBe("https://hf.co/v2/unsloth/SmolLM2-135M-Instruct-GGUF/manifests/Q4_K_M");
  });
  it("says when a model doesn't exist, and refuses anything that isn't a model name", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await ask("nope/not-real:1b")).toEqual({ name: "nope/not-real:1b", found: false });
    const bad = await GET(new Request("http://x/api/ollama-size?name=" + encodeURIComponent("http://evil.example/x y")));
    expect(bad.status).toBe(400);
  });
});
