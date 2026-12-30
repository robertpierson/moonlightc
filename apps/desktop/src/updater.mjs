// Updates like Claude's: check the project's published GitHub releases, download the installer in the background,
// check its SHA-256 against the one GitHub lists, then install quietly and reopen when the person says so.
// Drafts are never seen (the API only returns published releases), so nothing unreleased reaches anyone.
import { app } from "electron";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { newer } from "./updater-core.mjs";

const LATEST = "https://api.github.com/repos/robertpierson/stjarna/releases/latest";

let state = { status: "idle" }; // idle | checking | downloading | ready | error
let file;
const listeners = new Set();
const set = (s) => {
  state = s;
  for (const f of listeners) f(state);
};
export const status = () => state;
export const onChange = (f) => (listeners.add(f), () => listeners.delete(f));

export async function check() {
  if (process.platform !== "win32" || !app.isPackaged || state.status === "downloading" || state.status === "ready") return state;
  set({ status: "checking" });
  try {
    const r = await fetch(LATEST, { headers: { accept: "application/vnd.github+json", "user-agent": "Stjarna" }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`GitHub said ${r.status}`);
    const rel = await r.json();
    const version = String(rel.tag_name ?? "").replace(/^v/, "");
    if (!newer(version, app.getVersion())) return set({ status: "idle", latest: version }), state;
    const asset = (rel.assets ?? []).find((a) => /^(Stjarna|MoonlightC)-Setup-.*-x64\.exe$/.test(a.name));
    if (!asset) return set({ status: "idle", latest: version }), state;
    set({ status: "downloading", version });
    const bin = await fetch(asset.browser_download_url, { signal: AbortSignal.timeout(600_000) });
    if (!bin.ok) throw new Error(`Download failed (${bin.status})`);
    const buf = Buffer.from(await bin.arrayBuffer());
    const want = typeof asset.digest === "string" && asset.digest.startsWith("sha256:") ? asset.digest.slice(7) : undefined;
    if (!want) throw new Error("GitHub didn't list a checksum for the installer, so it wasn't used.");
    if (crypto.createHash("sha256").update(buf).digest("hex") !== want) throw new Error("The download didn't match its checksum, so it was thrown away.");
    file = path.join(os.tmpdir(), `Stjarna-update-${version}.exe`);
    fs.writeFileSync(file, buf);
    set({ status: "ready", version, notes: String(rel.body ?? "").slice(0, 2000) });
  } catch (e) {
    set({ status: "error", error: e instanceof Error ? e.message : String(e) });
  }
  return state;
}

// Left behind by an update that installed itself, so the new version starts in the tray instead of popping up.
const quietMark = () => path.join(app.getPath("userData"), "quiet-update");
export function cameBackQuietly() {
  if (!fs.existsSync(quietMark())) return false;
  fs.rmSync(quietMark(), { force: true });
  return true;
}

/** Runs the checked installer quietly; it closes this app, installs, and starts the new one. */
export function install(quit, quietly = false) {
  if (state.status !== "ready" || !file || !fs.existsSync(file)) return false;
  if (quietly) fs.writeFileSync(quietMark(), "");
  spawn(file, ["/S", "--force-run"], { detached: true, stdio: "ignore" }).unref();
  quit();
  return true;
}
