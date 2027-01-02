// Up to 0.8.2 the Windows program file was MoonlightC.exe. From 0.8.3 it is Stjarna.exe, in the same folder, with
// the same data folder. The installer moves the files and the Start menu and desktop shortcuts; this moves what
// Windows remembers by the program file's path: "open at sign-in" and the start-as-administrator task.
// (Taskbar pins are moved in shortcuts.mjs.)
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { oldExeFor } from "./shortcuts.mjs";

export const RUN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
export const ADMIN_TASK = "MoonlightC";

/** The lines of `reg query <key>`: each value's name, type and data. */
export function parseRegQuery(out) {
  return String(out)
    .split(/\r?\n/)
    .map((line) => line.match(/^\s{4}(.+?)\s{4}(REG_\w+)\s{4}(.*)$/))
    .filter(Boolean)
    .map(([, name, type, data]) => ({ name, type, data }));
}

/** The "open at sign-in" entries that still start the old program file, with the new one in their place. */
export function runFixes(values, oldExe, exe) {
  const low = oldExe.toLowerCase();
  return values
    .filter((v) => (v.type === "REG_SZ" || v.type === "REG_EXPAND_SZ") && v.data.toLowerCase().includes(low))
    .map((v) => ({ ...v, data: v.data.slice(0, v.data.toLowerCase().indexOf(low)) + exe + v.data.slice(v.data.toLowerCase().indexOf(low) + low.length) }));
}

/** schtasks prints its XML as UTF-16 on some Windows versions and as plain text on others. */
export const decodeText = (buf) => (buf.includes(0) ? buf.toString("utf16le") : buf.toString("utf8"));

/** Does the task's XML start the old program file? */
export const taskStartsOld = (xml, oldExe) => {
  const m = String(xml).match(/<Command>\s*"?([^<"]+?)"?\s*<\/Command>/i);
  return !!m && m[1].toLowerCase() === oldExe.toLowerCase();
};

export const repairTaskScript = (exe) => {
  const q = (s) => `'${s.replace(/'/g, "''")}'`;
  return `Set-ScheduledTask -TaskName ${ADMIN_TASK} -Action (New-ScheduledTaskAction -Execute ${q(exe)} -Argument '--hidden') | Out-Null`;
};

const run = (file, args, opts = {}) =>
  new Promise((done) => execFile(file, args, { windowsHide: true, encoding: "buffer", timeout: 15_000, ...opts }, (err, out) => done(err ? undefined : out)));

/**
 * Once per start on Windows, before the first window. Cheap when there's nothing left to move.
 * `elevated` runs a script with one Windows "Yes" (the same one the admin setting asks for).
 */
export async function moveFromOldName({ exe, dataDir, elevated, setLoginItem, log }) {
  const oldExe = oldExeFor(exe);
  if (!oldExe) return;
  // Open at sign-in: a value in your own part of the registry, no administrator rights needed.
  const out = await run("reg.exe", ["query", RUN_KEY]);
  for (const v of out ? runFixes(parseRegQuery(decodeText(out)), oldExe, exe) : []) {
    const ok = await run("reg.exe", ["add", RUN_KEY, "/v", v.name, "/t", v.type, "/d", v.data, "/f"]);
    log(`open at sign-in ${v.name}: ${ok ? "now starts Stjarna.exe" : "couldn't be changed"}`);
  }
  // Start as administrator: a task only an administrator can change, so this asks Windows once.
  const xml = await run("schtasks.exe", ["/query", "/tn", ADMIN_TASK, "/xml"]);
  if (!xml || !taskStartsOld(decodeText(xml), oldExe)) return;
  const asked = path.join(dataDir, "rename-task-asked");
  if (fs.existsSync(asked)) return;
  fs.writeFileSync(asked, new Date().toISOString());
  const r = await elevated(repairTaskScript(exe));
  const after = await run("schtasks.exe", ["/query", "/tn", ADMIN_TASK, "/xml"]);
  if (r.ok && after && !taskStartsOld(decodeText(after), oldExe)) return log("start as administrator now starts Stjarna.exe");
  // Without the "Yes" the task would start nothing at sign-in. The normal start at sign-in keeps Stjarna coming back.
  setLoginItem();
  log("start as administrator still pointed at MoonlightC.exe, so Stjarna opens at sign-in the normal way");
}
