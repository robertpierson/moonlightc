// Stjarna's own engine for models on this PC (llama.cpp's llama-server, MIT licensed). It's downloaded from the
// official llama.cpp GitHub releases on first use and checked against GitHub's sha256, runs hidden on 127.0.0.1 only,
// loads one model at a time and lets go of the memory after a while without use. Ollama is optional.
import { app } from "electron";
import { execFile, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { assetSha, isWriting, launchArgs, ollamaModels, partName, pickBackend, pickRelease, planLaunch, readGgufMeta, resolve } from "./engine-core.mjs";
import { hardware } from "./hardware.mjs";
import { userEnv } from "./ollama.mjs";

const run = promisify(execFile);
export const PORT = 39391;
const IDLE_MS = 15 * 60_000;
const root = () => path.join(app.getPath("userData"), "engine");
export const modelsDir = () => path.join(app.getPath("userData"), "models");
const current = () => path.join(root(), "current.json");

let child;
let loaded; // { id, file }
let idle;
let starting;

const readCurrent = () => {
  try {
    const c = JSON.parse(fs.readFileSync(current(), "utf8"));
    return c.bin && fs.existsSync(c.bin) ? c : undefined;
  } catch {
    return undefined;
  }
};

export async function status() {
  const c = readCurrent();
  return { installed: !!c, version: c?.tag, backend: c?.backend, running: !!child, writing: !!child && (await isWriting(PORT, 500)) !== "no", model: loaded?.id, port: PORT };
}

/** Lets go of the model once nothing has used it for a while. Never in the middle of a reply, however long that takes. */
async function rest() {
  if (child && (await isWriting(PORT)) !== "no") idle = setTimeout(rest, IDLE_MS);
  else await stop();
}

/** One model runs at a time. A reply that's still being written finishes before another model takes its place. */
async function untilDone() {
  for (let mute = 0; child && mute < 24; ) {
    const now = await isWriting(PORT);
    if (now === "no") return;
    // Two minutes without any answer: it hangs.
    mute = now === "mute" ? mute + 1 : 0;
    await new Promise((r) => setTimeout(r, 500));
  }
}

async function download(url, file, onProgress, signal) {
  const have = fs.existsSync(file) ? fs.statSync(file).size : 0;
  const res = await fetch(url, { headers: have ? { range: `bytes=${have}-` } : {}, signal, redirect: "follow" });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}). Check your internet connection and try again.`);
  const resumed = res.status === 206;
  const total = (Number(res.headers.get("content-length")) || 0) + (resumed ? have : 0);
  let got = resumed ? have : 0;
  const out = fs.createWriteStream(file, { flags: resumed ? "a" : "w" });
  try {
    for await (const chunk of res.body) {
      if (!out.write(chunk)) await new Promise((r) => out.once("drain", () => r(undefined)));
      got += chunk.length;
      onProgress?.(got, total);
    }
  } finally {
    await new Promise((r) => out.end(() => r(undefined)));
  }
  return got;
}

async function sha256(file) {
  const h = crypto.createHash("sha256");
  for await (const c of fs.createReadStream(file)) h.update(c);
  return h.digest("hex");
}

async function unzip(file, dir) {
  await fsp.mkdir(dir, { recursive: true });
  if (/\.tar\.gz$/i.test(file)) await run("tar", ["-xzf", file, "-C", dir], { windowsHide: true });
  else if (process.platform === "linux") await run("unzip", ["-o", "-q", file, "-d", dir]);
  else await run("tar", ["-xf", file, "-C", dir], { windowsHide: true }); // Windows 10+ and macOS ship bsdtar, which reads zip
}

async function findBin(dir) {
  const want = process.platform === "win32" ? "llama-server.exe" : "llama-server";
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    for (const e of await fsp.readdir(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.name === want) return p;
    }
  }
  return undefined;
}

/** Get the engine for this PC (about 30 to 600 MB depending on the graphics card). */
export async function install(onProgress) {
  // The ready-made builds are in the numbered releases (b11669 and so on); "Latest" is only a source tag.
  const res = await fetch("https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=10", { headers: { accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error("Couldn't reach GitHub to get the engine. Check your internet connection and try again.");
  const hw = await hardware();
  const backend = pickBackend(process.platform, hw.gpus);
  const { rel, files } = pickRelease(await res.json(), process.platform, process.arch, backend);
  if (!rel) throw new Error("There's no engine build for this computer yet.");
  const total = files.reduce((t, f) => t + (f.size ?? 0), 0);
  const dir = path.join(root(), String(rel.tag_name).replace(/[^\w.-]/g, ""));
  await fsp.mkdir(dir, { recursive: true });
  let done = 0;
  for (const f of files) {
    const zip = path.join(root(), f.name);
    await fsp.rm(zip, { force: true });
    await download(f.browser_download_url, zip, (got) => onProgress?.(Math.round(((done + got) / total) * 90), "Downloading the engine"));
    const want = assetSha(f);
    if (want && (await sha256(zip)) !== want) {
      await fsp.rm(zip, { force: true });
      throw new Error("The engine download didn't match its checksum, so it wasn't used. Try again.");
    }
    onProgress?.(Math.round(((done + (f.size ?? 0)) / total) * 90), "Unpacking");
    await unzip(zip, dir);
    await fsp.rm(zip, { force: true });
    done += f.size ?? 0;
  }
  const bin = await findBin(dir);
  if (!bin) throw new Error("The engine download didn't contain llama-server.");
  if (process.platform !== "win32") await fsp.chmod(bin, 0o755);
  // The CUDA runtime files sit next to the engine so Windows finds them.
  if (backend === "cuda") {
    for (const e of await fsp.readdir(dir)) if (/^cudart|^cublas/i.test(e) && path.dirname(bin) !== dir) await fsp.copyFile(path.join(dir, e), path.join(path.dirname(bin), e)).catch(() => {});
  }
  fs.writeFileSync(current(), JSON.stringify({ tag: rel.tag_name, backend, bin, at: Date.now() }));
  // Older versions of the engine aren't needed any more.
  for (const e of await fsp.readdir(root())) if (e !== path.basename(dir) && e !== "current.json") await fsp.rm(path.join(root(), e), { recursive: true, force: true }).catch(() => {});
  onProgress?.(100, "Ready");
  return status();
}

async function ollamaRoot() {
  return process.env.OLLAMA_MODELS || (await userEnv("OLLAMA_MODELS")) || path.join(os.homedir(), ".ollama", "models");
}

/** Every model this PC can run: ones downloaded in Stjarna, and ones Ollama already has (no second download). */
export async function models() {
  await fsp.mkdir(modelsDir(), { recursive: true });
  const own = [];
  for (const e of await fsp.readdir(modelsDir(), { withFileTypes: true })) {
    if (!e.isFile() || !/\.gguf$/i.test(e.name) || /-0000[2-9]-of-|-000[1-9]\d-of-/i.test(e.name) || /^mmproj/i.test(e.name)) continue;
    const file = path.join(modelsDir(), e.name);
    const proj = path.join(modelsDir(), `mmproj-${e.name}`);
    own.push({ id: e.name, name: e.name.replace(/\.gguf$/i, ""), file, size: fs.statSync(file).size, source: "moonlightc", ...(fs.existsSync(proj) ? { mmproj: proj } : {}) });
  }
  const fromOllama = (await ollamaModels(await ollamaRoot())).filter((m) => fs.existsSync(m.file)).map((m) => ({ ...m, source: "ollama" }));
  return [...own, ...fromOllama];
}

async function meta(file) {
  const fd = await fsp.open(file, "r");
  try {
    const buf = Buffer.alloc(16 * 1024 * 1024);
    const { bytesRead } = await fd.read(buf, 0, buf.length, 0);
    return readGgufMeta(buf.subarray(0, bytesRead)) ?? {};
  } finally {
    await fd.close();
  }
}

/** Will a model run well here? Shown before a download and in the list. */
export async function fit(sizeBytes, file) {
  const hw = await hardware();
  const vramGB = Math.max(0, ...hw.gpus.map((g) => g.vramGB || 0));
  /** @type {{ layers?: number, experts?: number, context?: number }} */
  const m = file ? await meta(file).catch(() => ({})) : {};
  return { ...planLaunch({ sizeBytes, layers: m.layers, experts: m.experts, vramGB, ramGB: hw.ramGB, context: m.context }), vramGB, ramGB: hw.ramGB };
}

/** A split model Ollama has, under the names the engine looks for: links next to its own files, so nothing is copied. */
async function linkParts(m) {
  const dir = path.join(path.dirname(m.parts[0]), "..", "stjarna-parts");
  await fsp.mkdir(dir, { recursive: true });
  const base = m.name.replace(/[^\w.-]+/g, "_");
  const names = m.parts.map((_, i) => path.join(dir, partName(base, i, m.parts.length)));
  for (const [i, to] of names.entries()) {
    await fsp.rm(to, { force: true });
    await fsp.link(m.parts[i], to);
  }
  return names[0];
}

const healthy = () =>
  fetch(`http://127.0.0.1:${PORT}/health`, { signal: AbortSignal.timeout(1500) })
    .then((r) => r.ok)
    .catch(() => false);

/** Load a model (if it isn't already) and answer when it's ready to chat. */
export async function ensure(id) {
  clearTimeout(idle);
  idle = setTimeout(rest, IDLE_MS);
  if (loaded?.id === id && child) return status();
  if (starting) await starting.catch(() => {});
  if (loaded?.id === id && child) return status();
  starting = (async () => {
    const c = readCurrent();
    if (!c) throw new Error("Stjarna's engine isn't set up yet. Open Settings > Local models and press Get the engine.");
    const m = (await models()).find((x) => x.id === id);
    if (!m) throw new Error("That model isn't on this PC any more. Download it again from the model menu.");
    await untilDone();
    await stop();
    await freeOllama();
    const file = m.parts ? await linkParts(m) : m.file;
    // Other apps use the graphics card too: count on what's free now, and when that's still too much, on less.
    const hw = await hardware();
    /** @type {{ layers?: number, experts?: number, context?: number }} */
    const info = await meta(m.file).catch(() => ({}));
    let vramGB = Math.max(0, ...hw.gpus.map((g) => Math.min(g.vramGB || 0, g.freeGB ?? Infinity)));
    for (;;) {
      try {
        return await load(c, m, file, planLaunch({ sizeBytes: m.size, layers: info.layers, experts: info.experts, context: info.context, vramGB, ramGB: hw.ramGB }));
      } catch (e) {
        if (!e.memory || vramGB <= 0) throw e;
        vramGB = Math.max(0, vramGB - 3);
      }
    }
  })();
  try {
    await starting;
  } finally {
    starting = undefined;
  }
  return status();
}

/** Ollama keeps its last model in memory for minutes. Two big models don't fit, so it lets go of its own first. */
async function freeOllama() {
  const at = "http://127.0.0.1:11434/api";
  const list = await fetch(`${at}/ps`, { signal: AbortSignal.timeout(1500) }).then((r) => r.json(), () => ({}));
  for (const m of list.models ?? []) await fetch(`${at}/generate`, { method: "POST", body: JSON.stringify({ model: m.name, keep_alive: 0 }), signal: AbortSignal.timeout(20_000) }).catch(() => {});
}

async function load(c, m, file, plan) {
  child = spawn(c.bin, launchArgs(file, PORT, plan, m.mmproj && fs.existsSync(m.mmproj) ? m.mmproj : undefined), { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], cwd: path.dirname(c.bin) });
  let tail = "";
  child.stderr.on("data", (d) => (tail = (tail + d).slice(-4000)));
  const me = child;
  child.on("exit", () => {
    if (child === me) {
      child = undefined;
      loaded = undefined;
    }
  });
  loaded = { id: m.id, file: m.file };
  for (let i = 0; i < 600; i++) {
    const memory = /out of memory|failed to allocate|unable to allocate/i.test(tail);
    if (!child || child !== me) throw Object.assign(new Error(`The model didn't load. ${memory ? "It needs more memory than this PC has free. Close other apps or pick a smaller model." : /unknown model architecture|unsupported/i.test(tail) ? "This engine doesn't know this kind of model yet. Update the engine in Settings > Local models." : "Try again, or pick another model."}`), { memory });
    if (await healthy()) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("The model is taking too long to load. Try again, or pick a smaller model.");
}

export async function stop() {
  clearTimeout(idle);
  const c = child;
  child = undefined;
  loaded = undefined;
  if (c) {
    c.kill();
    await new Promise((r) => (c.exitCode !== null ? r() : c.once("exit", r), setTimeout(r, 3000)));
  }
}

// ---- Downloads: any Hugging Face GGUF, or a model from Ollama's library, straight into Stjarna (no Ollama needed).

const downloads = new Map(); // id -> AbortController

export async function downloadModel(input, onProgress) {
  const r = await resolve(input);
  const total = r.files.reduce((t, f) => t + (f.size || 0), 0);
  await fsp.mkdir(modelsDir(), { recursive: true });
  const free = await fsp.statfs(modelsDir()).then((s) => s.bavail * s.bsize).catch(() => Infinity);
  const already = r.files.reduce((t, f) => t + (fs.existsSync(path.join(modelsDir(), f.name + ".part")) ? fs.statSync(path.join(modelsDir(), f.name + ".part")).size : 0), 0);
  if (total - already + 1024 ** 3 > free) throw new Error(`Not enough disk space: it needs ${(total / 1024 ** 3).toFixed(1)} GB and ${(free / 1024 ** 3).toFixed(1)} GB is free.`);
  const stop = new AbortController();
  downloads.set(r.name, stop);
  let done = 0;
  try {
    for (const f of r.files) {
      const final = path.join(modelsDir(), f.name);
      if (fs.existsSync(final)) {
        done += f.size || 0;
        continue;
      }
      const part = final + ".part";
      await download(f.url, part, (got) => onProgress?.({ name: r.name, got: done + got, total }), stop.signal);
      if (f.sha && /^[a-f0-9]{64}$/.test(f.sha) && (await sha256(part)) !== f.sha) {
        await fsp.rm(part, { force: true });
        throw new Error("The download didn't match its checksum, so it was deleted. Try again.");
      }
      await fsp.rename(part, final);
      done += f.size || 0;
    }
  } finally {
    downloads.delete(r.name);
  }
  return { name: r.name, id: r.files[0].name };
}

/** Pause a download: the part already downloaded is kept, and downloading again picks up from there. */
export function cancelDownload(name) {
  downloads.get(name)?.abort();
}

export async function removeModel(id) {
  if (!/^[^/\\]+\.gguf$/i.test(id)) throw new Error("Only models downloaded in Stjarna can be deleted here.");
  if (loaded?.id === id) await stop();
  const split = id.match(/^(.*)-\d{5}-of-(\d{5})\.gguf$/i);
  for (const e of await fsp.readdir(modelsDir())) {
    if (e === id || e === id + ".part" || e === `mmproj-${id}` || e === `mmproj-${id}.part` || (split && e.startsWith(split[1]) && e.includes(`-of-${split[2]}.gguf`))) await fsp.rm(path.join(modelsDir(), e), { force: true });
  }
}

export async function resolveSize(input) {
  const r = await resolve(input);
  return { name: r.name, size: r.files.reduce((t, f) => t + (f.size || 0), 0) };
}
