// Finds chat exports from ChatGPT and Claude that were already downloaded, so they can be brought in with one click.
// Only looks at .zip files sitting directly in the given folders, and only at their list of contents.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const BIGGEST = 500 * 1024 * 1024;

/** Does this zip hold a conversations.json? Reads its table of contents, nothing else. */
export function isChatExport(file) {
  const fd = fs.openSync(file, "r");
  try {
    const { size } = fs.fstatSync(fd);
    if (size < 22 || size > BIGGEST) return false;
    const tail = Buffer.alloc(Math.min(size, 65_557));
    fs.readSync(fd, tail, 0, tail.length, size - tail.length);
    const end = tail.lastIndexOf("PK\x05\x06", undefined, "latin1");
    if (end < 0 || end + 22 > tail.length) return false;
    const length = tail.readUInt32LE(end + 12);
    const at = tail.readUInt32LE(end + 16);
    if (at + length > size) return false;
    const list = Buffer.alloc(length);
    fs.readSync(fd, list, 0, length, at);
    return list.includes("conversations.json");
  } finally {
    fs.closeSync(fd);
  }
}

/** Exports in these folders, newest first. The page gets a name and an id, never a path it could change. */
export function findExports(folders) {
  const found = [];
  for (const folder of folders) {
    let names = [];
    try {
      names = fs.readdirSync(folder, { withFileTypes: true }).filter((f) => f.isFile() && /\.zip$/i.test(f.name)).map((f) => f.name);
    } catch {}
    for (const name of names) {
      const file = path.join(folder, name);
      try {
        if (isChatExport(file)) found.push({ id: createHash("sha256").update(file).digest("hex").slice(0, 16), name, file, at: fs.statSync(file).mtimeMs });
      } catch {}
    }
  }
  return found.sort((a, b) => b.at - a.at).slice(0, 10);
}
