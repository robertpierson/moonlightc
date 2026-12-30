import fs from "node:fs";
import path from "node:path";

// A real folder per Code project, so Claude Code works on the project itself (and the preview shows its work)
// instead of wherever it happens to start. Lives in ~/Stjarna Projects/<name>-<id> (home-folder.mjs).

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", ".vite", ".cache", "coverage", ".claude"]);
const MAX_FILE = 1_000_000;
export const MAX_TOTAL = 1_000_000; // same as the web app's MAX_PROJECT_CHARS

const safeName = (name) => String(name ?? "").replace(/[^\w\- ]+/g, "").trim().slice(0, 40) || "project";

/** The project's folder (created if needed). Found by id, so renaming the project keeps the same folder. */
export function folderFor(root, id, name) {
  if (!/^[0-9a-f-]{8,64}$/i.test(String(id))) throw new Error("Bad project id.");
  const tag = String(id).slice(0, 8);
  fs.mkdirSync(root, { recursive: true });
  const found = fs.readdirSync(root).find((d) => d.endsWith(`-${tag}`) && fs.statSync(path.join(root, d)).isDirectory());
  const dir = path.join(root, found ?? `${safeName(name)}-${tag}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** The real path of a project file inside `dir`, or an error. Links in existing parts are followed before checking. */
export function within(dir, p) {
  // eslint-disable-next-line no-control-regex -- control characters are refused
  const parts = String(p).split(/[\\/]+/).filter(Boolean);
  if (!parts.length || parts.some((x) => x === ".." || x === "." || /[:*?"<>|\u0000-\u001f]/.test(x))) throw new Error(`Refused path: ${p}`);
  const base = fs.realpathSync.native(dir);
  let real = path.join(base, ...parts);
  for (let up = real; up !== base; up = path.dirname(up)) {
    if (fs.existsSync(up)) {
      real = path.join(fs.realpathSync.native(up), path.relative(up, real));
      break;
    }
  }
  const r = path.relative(base, real);
  if (!r || r.startsWith("..") || path.isAbsolute(r)) throw new Error(`Refused path: ${p}`);
  return real;
}

/** Writes the project's files ("/src/App.js" style paths) into its folder. Never outside it. */
export function writeFiles(dir, files) {
  for (const [p, content] of Object.entries(files ?? {})) {
    const real = within(dir, p);
    fs.mkdirSync(path.dirname(real), { recursive: true });
    if (fs.existsSync(real) && fs.readFileSync(real, "utf8") === String(content)) continue;
    fs.writeFileSync(real, String(content));
  }
}

/** Reads the folder back as text files. Skips build output, dependencies, binaries and big files. */
export function readFiles(dir) {
  const files = {};
  const skipped = [];
  let total = 0;
  const walk = (abs, rel) => {
    for (const ent of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = `${rel}/${ent.name}`;
      if (ent.isSymbolicLink()) continue;
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name)) walk(path.join(abs, ent.name), r);
        continue;
      }
      if (!ent.isFile()) continue;
      const full = path.join(abs, ent.name);
      const size = fs.statSync(full).size;
      if (size > MAX_FILE) {
        skipped.push(r);
        continue;
      }
      const buf = fs.readFileSync(full);
      // Windows PowerShell's "echo hi > file.txt" saves UTF-16 text (it starts with FF FE).
      const utf16 = buf[0] === 0xff && buf[1] === 0xfe;
      const text = utf16 ? buf.toString("utf16le", 2) : buf.toString("utf8");
      if (text.includes("\0")) continue; // binary (images, fonts): stays in the folder only
      if (total + text.length > MAX_TOTAL) {
        skipped.push(r);
        continue;
      }
      total += text.length;
      files[r] = text;
    }
  };
  walk(dir, "");
  return { files, skipped };
}
