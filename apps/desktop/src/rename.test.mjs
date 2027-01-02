import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({ resolve: (s, c, next) => (s === "electron" ? { url: "data:text/javascript,export const shell = {}", shortCircuit: true } : next(s, c)) });
const { decodeText, parseRegQuery, repairTaskScript, runFixes, taskStartsOld } = await import("./rename.mjs");

const exe = "C:\\Users\\shawn\\AppData\\Local\\Programs\\moonlightc\\Stjarna.exe";
const oldExe = "C:\\Users\\shawn\\AppData\\Local\\Programs\\moonlightc\\MoonlightC.exe";

test("open at sign-in moves from MoonlightC.exe to Stjarna.exe, and nothing else changes", () => {
  const out = [
    "",
    "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run",
    `    app.moonlightc.desktop    REG_SZ    "${oldExe.toLowerCase()}" --hidden`,
    '    OneDrive    REG_SZ    "C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe" /background',
    "    Other    REG_SZ    D:\\Tools\\MoonlightC.exe",
    "",
  ].join("\r\n");
  const values = parseRegQuery(out);
  assert.equal(values.length, 3);
  assert.deepEqual(runFixes(values, oldExe, exe), [{ name: "app.moonlightc.desktop", type: "REG_SZ", data: `"${exe}" --hidden` }]);
});

test("the start-as-administrator task is seen as old only when it starts the old file", () => {
  const xml = (cmd) => `<?xml version="1.0" encoding="UTF-16"?><Task><Actions Context="Author"><Exec><Command>${cmd}</Command><Arguments>--hidden</Arguments></Exec></Actions></Task>`;
  assert.equal(taskStartsOld(xml(oldExe), oldExe), true);
  assert.equal(taskStartsOld(xml(`"${oldExe}"`), oldExe), true);
  assert.equal(taskStartsOld(xml(exe), oldExe), false);
  assert.equal(taskStartsOld("", oldExe), false);
  assert.equal(taskStartsOld(decodeText(Buffer.from(xml(oldExe), "utf16le")), oldExe), true);
  assert.equal(decodeText(Buffer.from("plain")), "plain");
});

test("the repair script only changes what the task starts, with the path quoted", () => {
  const s = repairTaskScript("C:\\Users\\o'brien\\Stjarna.exe");
  assert.equal(s, "Set-ScheduledTask -TaskName MoonlightC -Action (New-ScheduledTaskAction -Execute 'C:\\Users\\o''brien\\Stjarna.exe' -Argument '--hidden') | Out-Null");
});
