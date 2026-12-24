import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { copyExtension } from "./extension-core.mjs";

test("the extension's folder is updated only when the version differs", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-ext-"));
  const [from, to] = ["from", "to"].map((d) => path.join(dir, d));
  fs.mkdirSync(path.join(from, "icons"), { recursive: true });
  fs.mkdirSync(to);
  fs.writeFileSync(path.join(from, "icons", "16.png"), "x");
  fs.writeFileSync(path.join(from, "manifest.json"), JSON.stringify({ version: "2" }));
  fs.writeFileSync(path.join(to, "manifest.json"), JSON.stringify({ version: "1" }));
  assert.equal(copyExtension(from, to), true);
  assert.equal(fs.readFileSync(path.join(to, "icons", "16.png"), "utf8"), "x");
  assert.equal(copyExtension(from, to), false);
  assert.equal(copyExtension(path.join(dir, "missing"), to), false);
  fs.rmSync(dir, { recursive: true });
});
