// Your own project folder: what changed in it since the last commit, and the three things you do about it (look, commit,
// put aside). Runs git directly, never through a shell, and only in a folder the person
// picked and trusts (repo:trust in main.mjs): a project's own git settings can start programs.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const MAX_DIFF = 400_000;
const git = (dir, args, okCodes = [0]) =>
  new Promise((resolve, reject) =>
    // A repo's own settings can name a program to watch files or show diffs. Looking at a folder must not start one.
    // Started outside the project (-C goes in): Windows looks for programs in the starting folder first, and a downloaded
    // project could hold its own git.exe.
    execFile("git", ["-C", dir, "-c", "safe.bareRepository=explicit", "-c", "core.fsmonitor=false", "-c", "core.quotepath=false", ...args], { cwd: path.dirname(process.execPath), windowsHide: true, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", NoDefaultCurrentDirectoryInExePath: "1", GIT_OPTIONAL_LOCKS: "0" } }, (err, out, stderr) =>
      !err || okCodes.includes(/** @type {any} */ (err).code) ? resolve(out) : reject(new Error(String(stderr || err.message).trim().split("\n")[0].slice(0, 300))),
    ),
  );

/** Branch and changed files, or null when the folder isn't in a git project (or git isn't installed). */
export async function repoStatus(dir) {
  let root;
  try {
    root = (await git(dir, ["rev-parse", "--show-toplevel"])).trim();
  } catch {
    return null;
  }
  const [head, list, counts] = await Promise.all([
    git(root, ["branch", "--show-current"]),
    git(root, ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"]),
    git(root, ["diff", "--numstat", "-z", "--no-renames", "--no-ext-diff", "--no-textconv", "HEAD"]).catch(() => ""), // no commit yet
  ]);
  const lines = new Map(counts.split("\0").filter(Boolean).map((l) => ((a) => [a[2], { added: Number(a[0]) || 0, removed: Number(a[1]) || 0 }])(l.split("\t"))));
  const files = list.split("\0").filter(Boolean).map((l) => {
    const [state, file] = [l.slice(0, 2), l.slice(3)];
    return { path: file, state: state.includes("?") || state.includes("A") ? "new" : state.includes("D") ? "deleted" : "changed", ...(lines.get(file) ?? { added: 0, removed: 0 }) };
  });
  return { root, branch: head.trim() || "no branch", files };
}

/** Only files git just listed as changed: the page can't name any other path. */
async function chosen(dir, paths) {
  const s = await repoStatus(dir);
  if (!s) throw new Error("This folder isn't a git project.");
  const files = s.files.filter((f) => paths.includes(f.path));
  if (!files.length) throw new Error("Those files have no changes any more.");
  return { root: s.root, files };
}

export async function repoDiff(dir, file) {
  const { root, files } = await chosen(dir, [String(file)]);
  const args = ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames"];
  // A new file isn't in git yet, so it's compared with nothing (git ends with 1 then, which only means "different").
  const fresh = files[0].state === "new" && !(await git(root, ["ls-files", "--", `:(literal)${files[0].path}`]));
  if (fresh && fs.statSync(path.join(root, files[0].path)).size > MAX_DIFF) return "This file is too big to show here.";
  const out = await (fresh ? git(root, [...args, "--no-index", "--", "/dev/null", files[0].path], [0, 1]) : git(root, [...args, "HEAD", "--", `:(literal)${files[0].path}`]));
  return out.length > MAX_DIFF ? `${out.slice(0, MAX_DIFF)}\n(cut here, the rest is too long)` : out;
}

/** Commits just these files, with whatever checks the project runs on a commit. Never pushes. */
export async function repoCommit(dir, paths, message) {
  const text = String(message ?? "").trim();
  if (!text) throw new Error("Write what changed first.");
  const { root, files } = await chosen(dir, paths.map(String));
  const specs = files.map((f) => `:(literal)${f.path}`);
  await git(root, ["add", "-A", "--", ...specs]);
  await git(root, ["commit", "-m", text, "--", ...specs]);
  return (await git(root, ["rev-parse", "--short", "HEAD"])).trim();
}

/** Takes these changes out of the folder and keeps them in git's stash, so nothing is ever lost. */
export async function repoPutAside(dir, paths) {
  const { root, files } = await chosen(dir, paths.map(String));
  await git(root, ["stash", "push", "--include-untracked", "-m", "Put aside in Stjarna", "--", ...files.map((f) => `:(literal)${f.path}`)]);
}
/** Brings back what was put aside last, if Stjarna did it. */
export async function repoBringBack(dir) {
  const top = (await git(dir, ["stash", "list", "-1"])).trim();
  if (!top.includes("Put aside in Stjarna")) throw new Error("There is nothing to bring back.");
  await git(dir, ["stash", "pop"]);
}
