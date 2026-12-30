import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { repoBringBack, repoCommit, repoDiff, repoPutAside, repoStatus } from "./repo.mjs";

test("a project folder: see the changes, commit some, put the rest aside and bring them back", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stj-repo-"));
  try {
    assert.equal(await repoStatus(dir), null, "a plain folder is not a project");
    const g = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    g("init", "-b", "main");
    g("config", "user.email", "t@example.com");
    g("config", "user.name", "T");
    g("config", "commit.gpgsign", "false");
    g("config", "core.autocrlf", "false");
    fs.writeFileSync(path.join(dir, "a.txt"), "one\ntwo\n");
    fs.writeFileSync(path.join(dir, "old.txt"), "bye\n");
    g("add", ".");
    g("commit", "-m", "start");

    fs.writeFileSync(path.join(dir, "a.txt"), "one\nTWO\nthree\n");
    fs.writeFileSync(path.join(dir, "new file.txt"), "hello\n");
    fs.rmSync(path.join(dir, "old.txt"));
    const s = await repoStatus(dir);
    assert.equal(s.branch, "main");
    assert.deepEqual(
      s.files.toSorted((a, b) => a.path.localeCompare(b.path)),
      [
        { path: "a.txt", state: "changed", added: 2, removed: 1 },
        { path: "new file.txt", state: "new", added: 0, removed: 0 },
        { path: "old.txt", state: "deleted", added: 0, removed: 1 },
      ],
    );
    assert.match(await repoDiff(dir, "a.txt"), /-two\n\+TWO\n\+three/);
    assert.match(await repoDiff(dir, "new file.txt"), /\+hello/);
    await assert.rejects(repoDiff(dir, "../secret.txt"), /no changes/);
    await assert.rejects(repoCommit(dir, ["a.txt"], "  "), /Write what changed/);

    await repoCommit(dir, ["a.txt", "new file.txt"], "two files; $(rm -rf x) `y`");
    assert.equal(g("log", "-1", "--format=%s").trim(), "two files; $(rm -rf x) `y`");
    assert.deepEqual((await repoStatus(dir)).files.map((f) => f.path), ["old.txt"], "the file left out stays uncommitted");

    await assert.rejects(repoBringBack(dir), /nothing to bring back/);
    await repoPutAside(dir, ["old.txt"]);
    assert.equal(fs.existsSync(path.join(dir, "old.txt")), true);
    await repoBringBack(dir);
    assert.equal(fs.existsSync(path.join(dir, "old.txt")), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
