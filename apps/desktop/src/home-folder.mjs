import fs from "node:fs";
import path from "node:path";

/** A folder of ours in the person's home folder. Ones made when the app was called MoonlightC keep that name, with everything in them. */
export function homeFolder(home, name) {
  const old = path.join(home, `MoonlightC ${name}`);
  return fs.existsSync(old) ? old : path.join(home, `Stjarna ${name}`);
}
