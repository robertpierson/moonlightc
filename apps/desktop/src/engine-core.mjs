// Stjarna's own engine for models on this PC: llama.cpp's llama-server (MIT), fetched from its official GitHub
// releases on first use. Pure helpers here (tested in engine-core.test.mjs); engine.mjs does the work.
import fs from "node:fs/promises";
import path from "node:path";

/** Which official build fits this PC. NVIDIA gets CUDA, other graphics cards Vulkan, otherwise the CPU build. */
export function pickBackend(platform, gpus = []) {
  if (platform === "darwin") return "metal";
  const names = gpus.map((g) => String(g.model ?? "").toLowerCase());
  if (names.some((n) => /nvidia|geforce|rtx|gtx|quadro/.test(n))) return "cuda";
  if (names.some((n) => /radeon|amd|intel arc|\barc\b/.test(n))) return "vulkan";
  return "cpu";
}

/**
 * The release files to download for this PC: the engine, plus NVIDIA's runtime next to it on Windows CUDA builds.
 * Asset names look like llama-b7300-bin-win-cuda-12.4-x64.zip and cudart-llama-bin-win-cuda-12.4-x64.zip.
 */
export function pickAssets(assets, platform, arch, backend) {
  return pickZips(assets, platform, arch, backend).map(({ file, ...a }) => ({ ...a, name: file }));
}
function pickZips(assets, platform, arch, backend) {
  const zips = assets.filter((a) => /\.(zip|tar\.gz)$/i.test(a.name)).map((a) => ({ ...a, name: a.name.replace(/\.tar\.gz$/i, ".zip"), file: a.name }));
  const a64 = arch === "arm64";
  const find = (re) => zips.filter((a) => re.test(a.name));
  if (platform === "win32") {
    const cpuArch = a64 ? "arm64" : "x64";
    if (backend === "cuda" && !a64) {
      const engines = find(/^llama-.*-bin-win-cuda-([\d.]+)-x64\.zip$/i).sort((x, y) => cudaVer(y.name) - cudaVer(x.name));
      // Prefer CUDA 12 (works with any recent driver); CUDA 13 needs the newest drivers.
      const engine = engines.find((e) => cudaVer(e.name) < 13) ?? engines[0];
      if (engine) {
        const v = engine.name.match(/cuda-([\d.]+)-x64/i)?.[1];
        const runtime = zips.find((a) => new RegExp(`^cudart-llama-bin-win-cuda-${v?.replace(/\./g, "\\.")}-x64\\.zip$`, "i").test(a.name));
        return runtime ? [engine, runtime] : [engine];
      }
    }
    if (backend !== "cpu" && !a64) {
      const vk = find(/^llama-.*-bin-win-vulkan-x64\.zip$/i)[0];
      if (vk) return [vk];
    }
    const cpu = find(new RegExp(`^llama-.*-bin-win-cpu-${cpuArch}\\.zip$`, "i"))[0];
    return cpu ? [cpu] : [];
  }
  if (platform === "darwin") {
    const m = find(new RegExp(`^llama-.*-bin-macos-${a64 ? "arm64" : "x64"}\\.zip$`, "i"))[0];
    return m ? [m] : [];
  }
  if (backend !== "cpu" && !a64) {
    const vk = find(/^llama-.*-bin-ubuntu-vulkan-x64\.zip$/i)[0];
    if (vk) return [vk];
  }
  const l = find(new RegExp(`^llama-.*-bin-ubuntu-${a64 ? "arm64" : "x64"}\\.zip$`, "i"))[0];
  return l ? [l] : [];
}
/** The newest finished release that has a build for this PC (skips drafts and ones still uploading). */
export function pickRelease(releases, platform, arch, backend) {
  for (const rel of Array.isArray(releases) ? releases : []) {
    if (rel.draft) continue;
    const files = pickAssets(rel.assets ?? [], platform, arch, backend);
    if (files.length && files.every((f) => f.state !== "starter")) return { rel, files };
  }
  return { rel: undefined, files: [] };
}
const cudaVer = (name) => Number(name.match(/cuda-(\d+)\.(\d+)/i)?.slice(1).join(".") ?? 0);

/** GitHub lists a sha256 digest for each release file ("sha256:…"). */
export const assetSha = (a) => (typeof a.digest === "string" && a.digest.startsWith("sha256:") ? a.digest.slice(7).toLowerCase() : undefined);

// GGUF metadata: just enough to know the model's shape (layers, experts, context) before loading it.
const TYPES = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };
export function readGgufMeta(buf) {
  if (buf.length < 24 || buf.toString("latin1", 0, 4) !== "GGUF") return undefined;
  const meta = {};
  let o = 8;
  const n = Number(buf.readBigUInt64LE(16));
  o = 24;
  const str = () => {
    const len = Number(buf.readBigUInt64LE(o));
    o += 8;
    const s = buf.toString("utf8", o, o + len);
    o += len;
    return s;
  };
  const value = (t) => {
    switch (t) {
      case 0: return buf.readUInt8(o++);
      case 1: return buf.readInt8(o++);
      case 2: o += 2; return buf.readUInt16LE(o - 2);
      case 3: o += 2; return buf.readInt16LE(o - 2);
      case 4: o += 4; return buf.readUInt32LE(o - 4);
      case 5: o += 4; return buf.readInt32LE(o - 4);
      case 6: o += 4; return buf.readFloatLE(o - 4);
      case 7: return buf.readUInt8(o++) !== 0;
      case 8: return str();
      case 9: {
        const at = buf.readUInt32LE(o);
        const len = Number(buf.readBigUInt64LE(o + 4));
        o += 12;
        if (at === 8) {
          for (let i = 0; i < len; i++) str();
        } else {
          if (!TYPES[at]) throw new Error("bad array");
          o += TYPES[at] * len;
        }
        return undefined; // arrays (vocabularies) aren't needed
      }
      case 10: o += 8; return Number(buf.readBigUInt64LE(o - 8));
      case 11: o += 8; return Number(buf.readBigInt64LE(o - 8));
      case 12: o += 8; return buf.readDoubleLE(o - 8);
      default: throw new Error("bad type");
    }
  };
  try {
    for (let i = 0; i < n; i++) {
      const key = str();
      const t = buf.readUInt32LE(o);
      o += 4;
      const v = value(t);
      if (v !== undefined) meta[key] = v;
    }
  } catch {
    // The header ran past what was read: keep what was found.
  }
  const arch = meta["general.architecture"];
  const k = (s) => meta[`${arch}.${s}`];
  return {
    arch,
    name: meta["general.name"],
    layers: Number(k("block_count") ?? 0) || undefined,
    experts: Number(k("expert_count") ?? 0) || undefined,
    context: Number(k("context_length") ?? 0) || undefined,
  };
}

/**
 * How to run a model on this PC: all of it on the graphics card when it fits; for mixture-of-experts models, keep the
 * experts of some layers in system memory (fast on modern CPUs); for others, put as many layers on the card as fit.
 */
/** @param {{ sizeBytes: number, layers?: number, experts?: number, vramGB?: number, ramGB?: number, context?: number }} o */
export function planLaunch({ sizeBytes, layers, experts, vramGB, ramGB, context }) {
  const GB = 1024 ** 3;
  const size = sizeBytes / GB;
  const ctx = Math.min(context || 8192, 16384);
  const kvGB = 0.5 + ctx / 16384; // room for the context and the engine's own buffers
  const vram = Math.max(0, (vramGB || 0) - kvGB - 0.6);
  const fitsRam = size + 2 <= (ramGB || 0) + vram;
  if (!vramGB) return { gpuLayers: 0, cpuMoe: 0, ctx, where: "cpu", fits: fitsRam };
  if (size <= vram) return { gpuLayers: 999, cpuMoe: 0, ctx, where: "gpu", fits: true };
  const L = layers || 40;
  if (experts && experts > 1) {
    // Experts are most of an MoE model's weight; the rest (attention, shared parts) stays on the card.
    const perLayer = (size * 0.9) / L;
    const over = size - vram;
    const cpuMoe = Math.min(L, Math.max(1, Math.ceil(over / perLayer)));
    return { gpuLayers: 999, cpuMoe, ctx, where: "split", fits: fitsRam };
  }
  const gpuLayers = Math.max(0, Math.floor((L * vram) / size));
  return { gpuLayers, cpuMoe: 0, ctx, where: gpuLayers ? "split" : "cpu", fits: fitsRam };
}

export function launchArgs(file, port, plan, mmproj) {
  const args = ["-m", file, "--host", "127.0.0.1", "--port", String(port), "-c", String(plan.ctx), "--jinja"];
  // The vision part, when the model has one: it lets the model see pictures (screenshots included).
  // A model that doesn't fit on the card needs that room more, so then the vision part stays in normal memory.
  if (mmproj) args.push("--mmproj", mmproj, ...(plan.where === "gpu" ? [] : ["--no-mmproj-offload"]));
  if (plan.gpuLayers) args.push("-ngl", String(plan.gpuLayers));
  if (plan.cpuMoe) args.push("--n-cpu-moe", String(plan.cpuMoe));
  return args;
}

/** Whether the engine is writing a reply right now. "mute" means it gave no answer in time, which happens in the middle of heavy work. */
export async function isWriting(port, ms = 5000) {
  try {
    const slots = await (await fetch(`http://127.0.0.1:${port}/slots`, { signal: AbortSignal.timeout(ms) })).json();
    return Array.isArray(slots) && slots.some((s) => s.is_processing) ? "yes" : "no";
  } catch (e) {
    return e?.name === "TimeoutError" ? "mute" : "no";
  }
}

/** llama.cpp finds the other parts of a split model by this name pattern. */
export const partName = (base, i, of) => `${base}-${String(i + 1).padStart(5, "0")}-of-${String(of).padStart(5, "0")}.gguf`;

/** Models Ollama already downloaded are plain GGUF files: list them so they run here without downloading again. */
export async function ollamaModels(root) {
  const out = [];
  const manifests = path.join(root, "manifests");
  const walk = async (dir, depth) => {
    for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const p = path.join(dir, e.name);
      if (e.isDirectory() && depth > 0) await walk(p, depth - 1);
      else if (e.isFile()) {
        try {
          const m = JSON.parse(await fs.readFile(p, "utf8"));
          // A big model can come in parts: every one is a "model" layer, in order.
          const parts = (m.layers ?? []).filter((l) => l.mediaType === "application/vnd.ollama.image.model" && l.digest);
          if (!parts.length) continue;
          const blobs = parts.map((l) => path.join(root, "blobs", l.digest.replace(":", "-")));
          const proj = (m.layers ?? []).find((l) => l.mediaType === "application/vnd.ollama.image.projector");
          const rel = path.relative(manifests, p).split(path.sep);
          const host = rel[0];
          const tag = rel.pop();
          const repo = rel.slice(1).filter((x, i) => !(i === 0 && x === "library" && host === "registry.ollama.ai")).join("/");
          const name = `${host === "registry.ollama.ai" ? "" : `${host}/`}${repo}:${tag}`;
          out.push({ id: `ollama/${name}`, name, file: blobs[0], ...(blobs.length > 1 ? { parts: blobs } : {}), size: parts.reduce((t, l) => t + (l.size ?? 0), 0), ...(proj?.digest ? { mmproj: path.join(root, "blobs", proj.digest.replace(":", "-")) } : {}) });
        } catch {}
      }
    }
  };
  await walk(manifests, 4);
  return out;
}

/** Find the file(s) behind a name: hf.co/user/repo[:QUANT], a Hugging Face link, or an Ollama library name. */
export async function resolve(input, fetchFn = fetch) {
  let s = String(input).trim().replace(/^ollama\s+(run|pull)\s+/i, "").replace(/^https?:\/\//i, "").replace(/^(www\.)?huggingface\.co\//i, "hf.co/");
  if (/^hf\.co\//i.test(s) || /^[\w.-]+\/[\w.-]+-GGUF(:|$)/i.test(s)) {
    s = s.replace(/^hf\.co\//i, "");
    const [repo, quant] = s.split(":");
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("That isn't a Hugging Face model name.");
    const r = await fetchFn(`https://huggingface.co/api/models/${repo}/tree/main?recursive=true`);
    if (!r.ok) throw new Error(r.status === 404 ? "That model isn't on Hugging Face. Check the name." : "Couldn't reach Hugging Face. Try again.");
    const all = ((await r.json()) ?? []).filter((f) => f.type === "file" && /\.gguf$/i.test(f.path));
    const files = all.filter((f) => !/mmproj/i.test(f.path));
    const projs = all.filter((f) => /mmproj/i.test(f.path));
    const proj = projs.find((f) => /f16/i.test(f.path) && !/bf16/i.test(f.path)) ?? projs.find((f) => /bf16/i.test(f.path)) ?? projs.sort((a, b) => (a.lfs?.size ?? a.size) - (b.lfs?.size ?? b.size))[0];
    if (!files.length) throw new Error("That model has no GGUF files to run on this PC.");
    const want = (quant || "Q4_K_M").toLowerCase();
    const first = files.find((f) => f.path.toLowerCase().includes(want)) ?? files.find((f) => /q4_k_m/i.test(f.path)) ?? files.sort((a, b) => a.size - b.size)[0];
    // A model split in parts (…-00001-of-00003.gguf) needs every part.
    const split = first.path.match(/^(.*)-\d{5}-of-(\d{5})\.gguf$/i);
    const parts = split ? files.filter((f) => f.path.startsWith(split[1]) && f.path.endsWith(`-of-${split[2]}.gguf`)).sort((a, b) => a.path.localeCompare(b.path)) : [first];
    return {
      name: `hf.co/${repo}:${(first.path.match(/(i?q\d[\w]*|f16|bf16)/i)?.[1] ?? "file").toUpperCase()}`,
      files: [...parts, ...(proj ? [proj] : [])].map((f) => ({
        url: `https://huggingface.co/${repo}/resolve/main/${f.path.split("/").map(encodeURIComponent).join("/")}`,
        // The vision part is saved next to the model, named after it, so the engine finds it.
        name: f === proj ? `mmproj-${path.basename(parts[0].path)}` : path.basename(f.path),
        size: f.lfs?.size ?? f.size,
        sha: f.lfs?.oid,
      })),
    };
  }
  const m = s.match(/^([\w.-]+)(?:\/([\w.-]+))?(?::([\w.-]+))?$/);
  if (!m) throw new Error("That isn't a model name Stjarna knows.");
  const repoPath = m[2] ? `${m[1]}/${m[2]}` : `library/${m[1]}`;
  const tag = m[3] ?? "latest";
  const r = await fetchFn(`https://registry.ollama.ai/v2/${repoPath}/manifests/${tag}`, { headers: { accept: "application/vnd.docker.distribution.manifest.v2+json" } });
  if (!r.ok) throw new Error(r.status === 404 ? "That model isn't in Ollama's library. Check the name." : "Couldn't reach Ollama's library. Try again.");
  const man = await r.json();
  const layers = (man.layers ?? []).filter((l) => l.mediaType === "application/vnd.ollama.image.model");
  if (!layers.length) throw new Error("That model has no file Stjarna can run.");
  const base = `${repoPath.replace(/^library\//, "").replace(/\//g, "_")}-${tag}`;
  const proj = (man.layers ?? []).find((l) => l.mediaType === "application/vnd.ollama.image.projector");
  const blob = (l, name) => ({ url: `https://registry.ollama.ai/v2/${repoPath}/blobs/${l.digest}`, name, size: l.size, sha: l.digest.replace(/^sha256:/, "") });
  return { name: `${repoPath.replace(/^library\//, "")}:${tag}`, files: [...layers.map((l, i) => blob(l, layers.length > 1 ? partName(base, i, layers.length) : `${base}.gguf`)), ...(proj ? [blob(proj, `mmproj-${base}.gguf`)] : [])] };
}

