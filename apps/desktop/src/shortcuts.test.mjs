import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({ resolve: (s, c, next) => (s === "electron" ? { url: "data:text/javascript,export const shell = {}", shortCircuit: true } : next(s, c)) });
const { outdated } = await import("./shortcuts.mjs");

test("only this app's shortcuts with another picture are changed", () => {
  const exe = "C:\\Programs\\moonlightc\\MoonlightC.exe";
  const icon = "C:\\Programs\\moonlightc\\resources\\stjarna.ico";
  const link = (target, i) => ({ file: "x", target, icon: i });
  const old = link("C:\\Programs\\MoonlightC\\MoonlightC.exe", "");
  assert.deepEqual(outdated([old, link(exe, icon), link("C:\\Games\\other.exe", "")], icon, exe), [old]);
});
