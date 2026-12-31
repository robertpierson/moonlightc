import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { isWriting, launchArgs, ollamaModels, pickAssets, pickBackend, pickRelease, planLaunch, readGgufMeta, resolve } from "./engine-core.mjs";

const assets = [
  "llama-b7300-bin-win-cpu-x64.zip",
  "llama-b7300-bin-win-cpu-arm64.zip",
  "llama-b7300-bin-win-cuda-12.4-x64.zip",
  "llama-b7300-bin-win-cuda-13.1-x64.zip",
  "cudart-llama-bin-win-cuda-12.4-x64.zip",
  "cudart-llama-bin-win-cuda-13.1-x64.zip",
  "llama-b7300-bin-win-vulkan-x64.zip",
  "llama-b7300-bin-macos-arm64.zip",
  "llama-b7300-bin-ubuntu-x64.zip",
  "llama-b7300-bin-ubuntu-vulkan-x64.zip",
  "llama-b7300-xcframework.zip",
].map((name) => ({ name }));
const names = (a) => a.map((x) => x.name);

test("an NVIDIA card on Windows gets the CUDA 12 build and its runtime", () => {
  const b = pickBackend("win32", [{ model: "NVIDIA GeForce RTX 4070" }]);
  assert.equal(b, "cuda");
  assert.deepEqual(names(pickAssets(assets, "win32", "x64", b)), ["llama-b7300-bin-win-cuda-12.4-x64.zip", "cudart-llama-bin-win-cuda-12.4-x64.zip"]);
});

test("other cards get Vulkan, no card gets the CPU build, Macs get theirs", () => {
  assert.equal(pickBackend("win32", [{ model: "AMD Radeon RX 7800 XT" }]), "vulkan");
  assert.deepEqual(names(pickAssets(assets, "win32", "x64", "vulkan")), ["llama-b7300-bin-win-vulkan-x64.zip"]);
  assert.equal(pickBackend("win32", [{ model: "Microsoft Basic Display Adapter" }]), "cpu");
  assert.deepEqual(names(pickAssets(assets, "win32", "x64", "cpu")), ["llama-b7300-bin-win-cpu-x64.zip"]);
  assert.deepEqual(names(pickAssets(assets, "darwin", "arm64", "metal")), ["llama-b7300-bin-macos-arm64.zip"]);
  assert.deepEqual(names(pickAssets(assets, "linux", "x64", "cuda")), ["llama-b7300-bin-ubuntu-vulkan-x64.zip"]);
});

function gguf(kv) {
  const parts = [Buffer.from("GGUF"), u32(3), u64(0), u64(Object.keys(kv).length)];
  for (const [k, v] of Object.entries(kv)) {
    parts.push(s(k));
    if (typeof v === "string") parts.push(u32(8), s(v));
    else parts.push(u32(4), u32(v));
  }
  return Buffer.concat(parts);
}
function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }
function u64(n) { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; }
function s(t) { const x = Buffer.from(t); return Buffer.concat([u64(x.length), x]); }

test("reads a model's shape from its GGUF header", () => {
  const meta = readGgufMeta(gguf({ "general.architecture": "qwen3moe", "general.name": "Qwen", "qwen3moe.block_count": 48, "qwen3moe.expert_count": 128, "qwen3moe.context_length": 40960 }));
  assert.deepEqual(meta, { arch: "qwen3moe", name: "Qwen", layers: 48, experts: 128, context: 40960 });
  assert.equal(readGgufMeta(Buffer.from("nope")), undefined);
});

test("a 20 GB mixture-of-experts model on a 12 GB card keeps some experts in system memory", () => {
  const p = planLaunch({ sizeBytes: 20 * 1024 ** 3, layers: 48, experts: 128, vramGB: 12, ramGB: 32, context: 40960 });
  assert.equal(p.where, "split");
  assert.equal(p.gpuLayers, 999);
  assert.ok(p.cpuMoe > 10 && p.cpuMoe < 48, String(p.cpuMoe));
  assert.equal(p.fits, true);
  assert.deepEqual(launchArgs("m.gguf", 39391, p).slice(0, 4), ["-m", "m.gguf", "--host", "127.0.0.1"]);
  assert.ok(launchArgs("m.gguf", 39391, p).includes("--n-cpu-moe"));
  assert.ok(!launchArgs("m.gguf", 39391, p).includes("--mmproj"));
  const seen = launchArgs("m.gguf", 39391, p, "mmproj-m.gguf");
  assert.equal(seen[seen.indexOf("--mmproj") + 1], "mmproj-m.gguf");
});

test("a small model goes all on the card; a dense big one splits layers", () => {
  assert.equal(planLaunch({ sizeBytes: 5 * 1024 ** 3, layers: 36, vramGB: 12, ramGB: 32 }).where, "gpu");
  const dense = planLaunch({ sizeBytes: 20 * 1024 ** 3, layers: 64, vramGB: 12, ramGB: 32 });
  assert.equal(dense.cpuMoe, 0);
  assert.ok(dense.gpuLayers > 10 && dense.gpuLayers < 64);
  assert.equal(planLaunch({ sizeBytes: 60 * 1024 ** 3, layers: 80, vramGB: 12, ramGB: 32 }).fits, false);
});

test("finds the GGUF files of models Ollama downloaded", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-ollama-"));
  const man = (rel, digest) => {
    const p = path.join(root, "manifests", ...rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ layers: [{ mediaType: "application/vnd.ollama.image.template", digest: "sha256:t" }, { mediaType: "application/vnd.ollama.image.model", digest, size: 123 }] }));
  };
  man(["registry.ollama.ai", "library", "qwen3.5", "9b"], "sha256:aaa");
  man(["registry.ollama.ai", "huihui_ai", "Qwen4-abliterated", "35b"], "sha256:bbb");
  man(["hf.co", "unsloth", "SmolLM2-135M-Instruct-GGUF", "latest"], "sha256:ccc");
  const list = (await ollamaModels(root)).sort((a, b) => a.name.localeCompare(b.name));
  assert.deepEqual(list.map((m) => m.name), ["hf.co/unsloth/SmolLM2-135M-Instruct-GGUF:latest", "huihui_ai/Qwen4-abliterated:35b", "qwen3.5:9b"]);
  assert.equal(list[2].file, path.join(root, "blobs", "sha256-aaa"));
});

test("a model in two parts is listed, and downloaded, with both", async () => {
  const layers = ["a", "b"].map((d, i) => ({ mediaType: "application/vnd.ollama.image.model", digest: `sha256:${d}`, size: i + 1 }));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-ollama-"));
  fs.mkdirSync(path.join(root, "manifests", "registry.ollama.ai", "me", "big"), { recursive: true });
  fs.writeFileSync(path.join(root, "manifests", "registry.ollama.ai", "me", "big", "q3"), JSON.stringify({ layers }));
  const [m] = await ollamaModels(root);
  assert.deepEqual([m.size, m.parts], [3, ["sha256-a", "sha256-b"].map((f) => path.join(root, "blobs", f))]);
  const r = await resolve("me/big:q3", async () => reply({ layers }));
  assert.deepEqual(r.files.map((f) => f.name), ["me_big-q3-00001-of-00002.gguf", "me_big-q3-00002-of-00002.gguf"]);
});

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

test("finds the Q4_K_M file of a Hugging Face model, with its vision part saved next to it", async () => {
  const seen = [];
  const r = await resolve("hf.co/Abiray/Muse-Glimmer-1.5-30B-Uncensored-abliterated-i1-GGUF", async (url) => {
    seen.push(url);
    return reply([
      { type: "file", path: "Muse-Glimmer-1.5-30B-Uncensored-IQ2_M.gguf", size: 10 },
      { type: "file", path: "Muse-Glimmer-1.5-30B-Uncensored-Q4_K_M.gguf", size: 18, lfs: { size: 18_000_000_000, oid: "a".repeat(64) } },
      { type: "file", path: "mmproj-Muse-Glimmer-1.5-30B-Uncensored-BF16.gguf", size: 1 },
      { type: "file", path: "README.md", size: 1 },
    ]);
  });
  assert.equal(seen[0], "https://huggingface.co/api/models/Abiray/Muse-Glimmer-1.5-30B-Uncensored-abliterated-i1-GGUF/tree/main?recursive=true");
  assert.equal(r.name, "hf.co/Abiray/Muse-Glimmer-1.5-30B-Uncensored-abliterated-i1-GGUF:Q4_K_M");
  assert.equal(r.files.length, 2);
  assert.equal(r.files[0].size, 18_000_000_000);
  assert.match(r.files[0].url, /resolve\/main\/Muse-Glimmer-1\.5-30B-Uncensored-Q4_K_M\.gguf$/);
  assert.match(r.files[1].url, /resolve\/main\/mmproj-Muse-Glimmer-1\.5-30B-Uncensored-BF16\.gguf$/);
  assert.equal(r.files[1].name, "mmproj-Muse-Glimmer-1.5-30B-Uncensored-Q4_K_M.gguf");
});

test("a model in parts downloads every part; a chosen quant is honored", async () => {
  const files = [1, 2, 3].map((i) => ({ type: "file", path: `Q8_0/big-Q8_0-0000${i}-of-00003.gguf`, size: 5 })).concat([{ type: "file", path: "big-Q4_K_M.gguf", size: 3 }]);
  const r = await resolve("https://huggingface.co/user/big-GGUF:Q8_0", async () => reply(files));
  assert.deepEqual(r.files.map((f) => f.name), ["big-Q8_0-00001-of-00003.gguf", "big-Q8_0-00002-of-00003.gguf", "big-Q8_0-00003-of-00003.gguf"]);
});

test("an Ollama library name downloads its model file straight from Ollama's registry", async () => {
  const seen = [];
  const r = await resolve("huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q3_K_XL", async (url) => {
    seen.push(url);
    return reply({ layers: [{ mediaType: "application/vnd.ollama.image.template", digest: "sha256:t" }, { mediaType: "application/vnd.ollama.image.model", digest: `sha256:${"b".repeat(64)}`, size: 32 }] });
  });
  assert.equal(seen[0], "https://registry.ollama.ai/v2/huihui_ai/Qwen4-abliterated/manifests/35b-a3b-UD-Q3_K_XL");
  assert.equal(r.name, "huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q3_K_XL");
  assert.equal(r.files[0].url, `https://registry.ollama.ai/v2/huihui_ai/Qwen4-abliterated/blobs/sha256:${"b".repeat(64)}`);
  assert.equal(r.files[0].name, "huihui_ai_Qwen4-abliterated-35b-a3b-UD-Q3_K_XL.gguf");
  assert.equal(r.files.length, 1);
  const seeing = await resolve("gemma4:12b", async () => reply({ layers: [{ mediaType: "application/vnd.ollama.image.model", digest: "sha256:m", size: 8 }, { mediaType: "application/vnd.ollama.image.projector", digest: "sha256:p", size: 1 }] }));
  assert.deepEqual(seeing.files.map((f) => f.name), ["gemma4-12b.gguf", "mmproj-gemma4-12b.gguf"]);
  const lib = await resolve("qwen3.5:9b", async (url) => (seen.push(url), reply({ layers: [{ mediaType: "application/vnd.ollama.image.model", digest: "sha256:c", size: 6 }] })));
  assert.equal(seen[1], "https://registry.ollama.ai/v2/library/qwen3.5/manifests/9b");
  assert.equal(lib.name, "qwen3.5:9b");
  await assert.rejects(resolve("nope:1b", async () => reply({}, 404)), /isn't in Ollama's library/);
});

test("release archives in .tar.gz are picked too", () => {
  assert.deepEqual(names(pickAssets([{ name: "llama-b1-bin-ubuntu-x64.tar.gz" }], "linux", "x64", "cpu")), ["llama-b1-bin-ubuntu-x64.tar.gz"]);
});

test("skips the source-only Latest release and takes the newest numbered build", () => {
  const releases = [
    { tag_name: "v0.7.0", assets: [{ name: "nightly-tag.txt" }] },
    { tag_name: "b11669", assets: [{ name: "llama-b11669-bin-win-cuda-12.4-x64.zip" }, { name: "cudart-llama-bin-win-cuda-12.4-x64.zip" }, { name: "llama-b11669-bin-win-cuda-13.4-x64.zip" }, { name: "llama-b11669-bin-macos-arm64.tar.gz" }] },
  ];
  const { rel, files } = pickRelease(releases, "win32", "x64", "cuda");
  assert.equal(rel.tag_name, "b11669");
  assert.deepEqual(names(files), ["llama-b11669-bin-win-cuda-12.4-x64.zip", "cudart-llama-bin-win-cuda-12.4-x64.zip"]);
  assert.deepEqual(names(pickRelease(releases, "darwin", "arm64", "metal").files), ["llama-b11669-bin-macos-arm64.tar.gz"]);
});

test("knows when the engine is still writing, so a long reply isn't cut off", async () => {
  let answer = [{ is_processing: false }, { is_processing: true }];
  const server = http.createServer((_q, r) => answer && r.end(JSON.stringify(answer)));
  await new Promise((r) => server.listen(0, "127.0.0.1", () => r(undefined)));
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  assert.equal(await isWriting(port), "yes");
  answer = [{ is_processing: false }];
  assert.equal(await isWriting(port), "no");
  answer = undefined;
  assert.equal(await isWriting(port, 100), "mute");
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  assert.equal(await isWriting(port), "no");
});
