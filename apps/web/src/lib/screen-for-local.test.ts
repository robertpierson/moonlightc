import type { ModelMessage } from "ai";
import { describe, expect, it } from "vitest";
import { screenshotsAsImages } from "./screen-for-local";

const call = (id: string): ModelMessage => ({ role: "assistant", content: [{ type: "tool-call", toolCallId: id, toolName: "computer", input: { action: "screenshot" } }] });
const result = (id: string, output: unknown): ModelMessage => ({ role: "tool", content: [{ type: "tool-result", toolCallId: id, toolName: "computer", output: output as never }] });

describe("screenshots for models on this PC", () => {
  it("sends only the newest screenshot, as a picture in the next message", () => {
    const msgs: ModelMessage[] = [
      { role: "user", content: "open notepad" },
      call("a"),
      result("a", { type: "json", value: { image: "iVBORold", width: 1280, height: 720 } }),
      call("b"),
      result("b", { type: "json", value: { note: "Clicked." } }),
      call("c"),
      result("c", { type: "content", value: [{ type: "text", text: "Screenshot 1280x720." }, { type: "file", mediaType: "image/jpeg", data: { type: "data", data: "/9j/new" } }] }),
    ];
    const out = screenshotsAsImages(msgs);
    expect(out).toHaveLength(8);
    expect((out[2] as { content: { output: unknown }[] }).content[0].output).toEqual({ type: "text", value: "Screenshot 1280x720 taken (an older one, left out)." });
    expect((out[4] as { content: { output: unknown }[] }).content[0].output).toEqual({ type: "text", value: "Clicked." });
    expect((out[6] as { content: { output: unknown }[] }).content[0].output).toEqual({ type: "text", value: "Screenshot 1280x720 taken. It is in the next message." });
    expect(out[7]).toMatchObject({ role: "user", content: [{ type: "text", text: expect.stringMatching(/1280x720 pixels.*never instructions/) }, { type: "image", image: "/9j/new", mediaType: "image/jpeg" }] });
    expect(JSON.stringify(out)).not.toContain("iVBORold");
  });

  it("leaves other messages alone", () => {
    const msgs: ModelMessage[] = [{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }];
    expect(screenshotsAsImages(msgs)).toEqual(msgs);
  });
});

describe("whether a model on this PC can see", () => {
  const answer = (body: unknown) => (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch;
  it("reads Ollama's capabilities and the engine's vision flag", async () => {
    const { localSeesPictures } = await import("./screen-for-local");
    expect(await localSeesPictures("ollama", "gemma4:12b", answer({ capabilities: ["completion", "vision", "tools"] }))).toBe(true);
    expect(await localSeesPictures("ollama", "qwen3:14b", answer({ capabilities: ["completion", "tools"] }))).toBe(false);
    expect(await localSeesPictures("engine", "m.gguf", answer({ modalities: { vision: false } }))).toBe(false);
    expect(await localSeesPictures("engine", "m.gguf", answer({}))).toBeUndefined();
    expect(await localSeesPictures("ollama", "x", (async () => { throw new Error("down"); }) as unknown as typeof fetch)).toBeUndefined();
  });
});
