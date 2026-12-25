import { describe, expect, it } from "vitest";
import { formatSize, parseOllamaName, sameModel } from "./ollama-name";

describe("Ollama names", () => {
  it("reads library, user and Hugging Face names", () => {
    expect(parseOllamaName("qwen3.5:9b")).toEqual({ name: "qwen3.5:9b", host: "registry.ollama.ai", path: "library/qwen3.5", tag: "9b" });
    expect(parseOllamaName("huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q4_K_M")).toEqual({
      name: "huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q4_K_M",
      host: "registry.ollama.ai",
      path: "huihui_ai/Qwen4-abliterated",
      tag: "35b-a3b-UD-Q4_K_M",
    });
    expect(parseOllamaName("https://huggingface.co/unsloth/SmolLM2-135M-Instruct-GGUF")?.name).toBe("hf.co/unsloth/SmolLM2-135M-Instruct-GGUF:latest");
    expect(parseOllamaName("ollama run llama3.2")?.name).toBe("llama3.2:latest");
  });
  it("refuses things that aren't model names", () => {
    expect(parseOllamaName("how good is qwen")).toBeUndefined();
    expect(parseOllamaName("a/b/c:d")).toBeUndefined();
    expect(parseOllamaName("evil.com/../x")).toBeUndefined();
    expect(parseOllamaName("")).toBeUndefined();
  });
  it("matches the same model however it's written", () => {
    expect(sameModel("Llama3.2", "llama3.2:latest")).toBe(true);
    expect(sameModel("huihui_ai/qwen4-abliterated:35b-a3b-ud-q4_k_m", "huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q4_K_M")).toBe(true);
    expect(sameModel("qwen3.5:9b", "qwen3.5:4b")).toBe(false);
  });
  it("shows sizes plainly", () => {
    expect(formatSize(21_500_000_000)).toBe("21.5 GB");
    expect(formatSize(105_000_000)).toBe("105 MB");
  });
});
