import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({ resolve: (s, c, next) => (s === "electron" ? { url: "data:text/javascript,export const shell = {}", shortCircuit: true } : next(s, c)) });
const { APP_ID, oldExeFor, outdated } = await import("./shortcuts.mjs");

test("only this app's shortcuts with another picture, ID or name are changed", () => {
  const exe = "C:\\Programs\\moonlightc\\Stjarna.exe";
  const icon = "C:\\Programs\\moonlightc\\resources\\stjarna.ico";
  const good = { file: "C:\\Pins\\Stjarna.lnk", target: exe, icon, appUserModelId: APP_ID };
  const old = [
    { ...good, target: "C:\\Programs\\MoonlightC\\MoonlightC.exe", icon: "" },
    { ...good, appUserModelId: "electron.app.Stjarna" },
    { ...good, file: "C:\\Pins\\MoonlightC.lnk" },
  ];
  assert.deepEqual(outdated([...old, good, { ...good, target: "C:\\Games\\other.exe", icon: "" }], icon, exe), old);
});

test("the ID is the one the installer uses", async () => {
  const { default: pkg } = await import("../package.json", { with: { type: "json" } });
  assert.equal(APP_ID, pkg.build.appId);
});

test("a pin to MoonlightC.exe from before the rename is moved to Stjarna.exe", () => {
  const exe = "C:\\Programs\\moonlightc\\Stjarna.exe";
  const icon = "C:\\Programs\\moonlightc\\resources\\stjarna.ico";
  const pin = { file: "C:\\Pins\\Stjarna.lnk", target: "C:\\Programs\\moonlightc\\MoonlightC.exe", icon, appUserModelId: APP_ID };
  assert.deepEqual(outdated([pin], icon, exe), [pin]);
  assert.equal(oldExeFor(exe), "C:\\Programs\\moonlightc\\MoonlightC.exe");
  assert.equal(oldExeFor("C:\\Programs\\moonlightc\\MoonlightC.exe"), undefined);
  // Someone else's MoonlightC.exe in another folder is left alone.
  assert.deepEqual(outdated([{ ...pin, target: "D:\\Copy\\MoonlightC.exe" }], icon, exe), []);
});
