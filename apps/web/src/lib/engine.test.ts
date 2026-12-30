import { afterEach, expect, it, vi } from "vitest";

const bridge = { engine: { status: vi.fn(), install: vi.fn(), ensure: vi.fn() }, ollama: { status: vi.fn(async () => ({ installed: true, running: true, models: [] })) } };
vi.mock("./desktop", () => ({ desktop: () => bridge }));
const { runHere, viaEngine } = await import("./engine");
const ask = (modelId: string) => ({ connection: { providerId: "ollama" }, modelId, thinking: "low" });
afterEach(() => vi.clearAllMocks());

it("a model Ollama downloaded runs in the app's own engine, which is fetched the first time", async () => {
  bridge.engine.status.mockResolvedValue({ installed: false });
  await runHere("big:q3");
  expect(bridge.engine.install).toHaveBeenCalledOnce();
  expect(bridge.engine.ensure).toHaveBeenCalledWith("ollama/big:q3");
  expect(viaEngine(ask("big:q3"))).toEqual({ connection: { providerId: "engine" }, modelId: "ollama/big:q3", thinking: "low" });
  expect(viaEngine(ask("other"))).toEqual(ask("other"));
});

it("a kind only Ollama knows stays there; one that's too big says so", async () => {
  bridge.engine.status.mockResolvedValue({ installed: true });
  bridge.engine.ensure.mockRejectedValueOnce(new Error("This engine doesn't know this kind of model yet."));
  await runHere("odd");
  expect(viaEngine(ask("odd"))).toEqual(ask("odd"));
  bridge.engine.ensure.mockRejectedValueOnce(new Error("It needs more memory than this PC has free."));
  await expect(runHere("huge")).rejects.toThrow("more memory");
});
