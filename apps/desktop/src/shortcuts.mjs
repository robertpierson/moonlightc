// How Windows names and draws the app on the taskbar and in the Start menu.
// The picture: Windows remembers it by the file it came from, and the program kept its place when the logo changed. So
// shortcuts point at an icon file of their own.
// The name: Windows ties a window to a shortcut by an ID. Without the same ID on both it used the name it remembered for
// the program file, MoonlightC, also for new taskbar pins.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { shell } from "electron";

/** The ID the installer puts on the Start menu shortcut ("appId" in package.json). */
export const APP_ID = "app.moonlightc.desktop";

/** The app's own shortcuts that still use another picture, ID or name. */
export const outdated = (links, icon, exe) =>
  links.filter((l) => l.target.toLowerCase() === exe.toLowerCase() && (l.icon?.toLowerCase() !== icon.toLowerCase() || l.appUserModelId !== APP_ID || path.win32.basename(l.file) !== "Stjarna.lnk"));

/** Call before the first window opens, so Windows puts that window on the right pin. */
export function fixShortcuts(icon, exe) {
  const roaming = String(process.env.APPDATA);
  const pins = path.join(roaming, "Microsoft/Internet Explorer/Quick Launch/User Pinned/TaskBar");
  const files = [path.join(pins, "Stjarna.lnk"), path.join(pins, "MoonlightC.lnk"), path.join(roaming, "Microsoft/Windows/Start Menu/Programs/Stjarna.lnk")];
  const links = files.flatMap((file) => {
    try {
      return [{ file, ...shell.readShortcutLink(file) }];
    } catch {
      return []; // not there
    }
  });
  const old = outdated(links, icon, exe);
  if (!old.length) return;
  let notify = (..._a) => {}; // without it Windows notices at the next sign-in
  try {
    notify = createRequire(import.meta.url)("koffi").load("shell32.dll").func("void __stdcall SHChangeNotify(long event, uint32 flags, str16 a, str16 b)");
  } catch {}
  for (const l of old) {
    shell.writeShortcutLink(l.file, "update", { target: l.target, icon, iconIndex: 0, appUserModelId: APP_ID, description: "Stjarna" });
    notify(0x2000, 0x0005, l.file, null); // this item changed
    const named = path.join(path.dirname(l.file), "Stjarna.lnk");
    if (fs.existsSync(named)) continue;
    try {
      fs.renameSync(l.file, named);
      notify(0x0001, 0x0005, l.file, named); // and has a new name
    } catch {} // in use: next start
  }
  notify(0x08000000, 0, null, null); // look at icons again
}
