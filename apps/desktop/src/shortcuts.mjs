// Windows remembers a shortcut's picture by the file it came from. The program kept its place when the logo changed, so
// the taskbar went on showing the old one. Shortcuts now point at an icon file of their own, and Windows is told.
import { createRequire } from "node:module";
import path from "node:path";
import { shell } from "electron";

/** The app's own shortcuts that still use another picture. */
export const outdated = (links, icon, exe) => links.filter((l) => l.target.toLowerCase() === exe.toLowerCase() && l.icon?.toLowerCase() !== icon.toLowerCase());

export function freshIcons(icon, exe) {
  const roaming = String(process.env.APPDATA);
  const files = [path.join(roaming, "Microsoft/Internet Explorer/Quick Launch/User Pinned/TaskBar/Stjarna.lnk"), path.join(roaming, "Microsoft/Windows/Start Menu/Programs/Stjarna.lnk")].map(path.normalize);
  const links = files.flatMap((file) => {
    try {
      return [{ file, ...shell.readShortcutLink(file) }];
    } catch {
      return []; // not pinned
    }
  });
  const old = outdated(links, icon, exe);
  if (!old.length) return;
  for (const l of old) shell.writeShortcutLink(l.file, "update", { target: l.target, icon, iconIndex: 0 });
  try {
    const notify = createRequire(import.meta.url)("koffi").load("shell32.dll").func("void __stdcall SHChangeNotify(long event, uint32 flags, str16 a, str16 b)");
    for (const l of old) notify(0x2000, 0x0005, l.file, null); // this item changed
    notify(0x08000000, 0, null, null); // look at icons again
  } catch {
    // Windows then notices at the next sign-in.
  }
}
