// Copies the Chrome extension's files into the folder Chrome loaded it from. manifest.json goes last: the extension
// restarts itself when it sees a new version there, and by then every other file is in place.
import fs from "node:fs";
import path from "node:path";

const version = (dir) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")).version;
  } catch {
    return undefined;
  }
};

/** Returns true when it copied something. */
export function copyExtension(from, to) {
  if (!version(from) || version(from) === version(to)) return false;
  for (const f of fs.readdirSync(from)) if (f !== "manifest.json") fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  fs.copyFileSync(path.join(from, "manifest.json"), path.join(to, "manifest.json"));
  return true;
}
