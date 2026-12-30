import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { folderFor, readFiles, writeFiles } from "./code-folder.mjs";
import { homeFolder } from "./home-folder.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "moonc-code-"));

test("project folder is found by id after a rename", () => {
  const root = tmp();
  const a = folderFor(root, "ccda67c9-bdc0-4844-a1b5-361373005667", "Black/Jack!");
  assert.equal(path.basename(a), "BlackJack-ccda67c9");
  assert.equal(folderFor(root, "ccda67c9-bdc0-4844-a1b5-361373005667", "New name"), a);
  assert.throws(() => folderFor(root, "../../evil", "x"));
});

test("files round-trip, and nothing is written outside the folder", () => {
  const dir = tmp();
  writeFiles(dir, { "/index.html": "<h1>hi</h1>", "/src/App.js": "x", "/.gitignore": "node_modules" });
  fs.mkdirSync(path.join(dir, "node_modules", "react"), { recursive: true });
  fs.writeFileSync(path.join(dir, "node_modules", "react", "index.js"), "big");
  fs.writeFileSync(path.join(dir, "logo.png"), Buffer.from([137, 80, 0, 1]));
  const { files } = readFiles(dir);
  assert.deepEqual(Object.keys(files).sort(), ["/.gitignore", "/index.html", "/src/App.js"]);
  for (const bad of ["/../x.txt", "/a/../../x", "C:/Windows/x", "/a:b"]) assert.throws(() => writeFiles(dir, { [bad]: "x" }), /Refused/);
  assert.equal(fs.existsSync(path.join(path.dirname(dir), "x.txt")), false);
});

test("a junction inside the folder can't lead outside it", () => {
  const dir = tmp();
  const outside = tmp();
  fs.symlinkSync(outside, path.join(dir, "link"), "junction");
  assert.throws(() => writeFiles(dir, { "/link/x.txt": "x" }), /Refused/);
  assert.equal(fs.existsSync(path.join(outside, "x.txt")), false);
  assert.deepEqual(readFiles(dir).files, {});
});

test("text saved by Windows PowerShell (UTF-16) is read as text", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "made.txt"), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("made here\r\n", "utf16le")]));
  assert.deepEqual(readFiles(dir).files, { "/made.txt": "made here\r\n" });
});

test("folders from before the new name are kept, new ones are called Stjarna", () => {
  const home = tmp();
  assert.equal(homeFolder(home, "Projects"), path.join(home, "Stjarna Projects"));
  fs.mkdirSync(path.join(home, "MoonlightC Projects"));
  assert.equal(homeFolder(home, "Projects"), path.join(home, "MoonlightC Projects"));
});
