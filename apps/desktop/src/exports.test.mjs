import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { findExports } from "./exports.mjs";

/** A zip's table of contents with one empty file in it: all findExports reads. */
function zip(name) {
  const entry = Buffer.alloc(46);
  entry.write("PK\x01\x02", 0, "latin1");
  entry.writeUInt16LE(name.length, 28);
  const list = Buffer.concat([entry, Buffer.from(name)]);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt32LE(list.length, 12);
  return Buffer.concat([list, end]);
}

test("finds chat exports in a folder and leaves every other file alone", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "exports-"));
  fs.writeFileSync(path.join(dir, "chatgpt.zip"), zip("conversations.json"));
  fs.writeFileSync(path.join(dir, "holiday.zip"), zip("beach.jpg"));
  fs.writeFileSync(path.join(dir, "broken.zip"), "not a zip at all, just some text");
  fs.writeFileSync(path.join(dir, "conversations.json"), "[]");
  assert.deepEqual(findExports([dir, path.join(dir, "missing")]).map((f) => f.name), ["chatgpt.zip"]);
  fs.rmSync(dir, { recursive: true });
});
