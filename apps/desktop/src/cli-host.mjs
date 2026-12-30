import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

/**
 * `moonlightc` in a terminal talks to the running app here: this PC only, with a secret kept in your own app folder.
 * The app itself answers (send → the window, reply ← the window), so the terminal uses the same models and keys.
 */
export function startCliHost({ file, send }) {
  const token = crypto.randomBytes(24).toString("hex");
  const waiting = new Map(); // id -> { res, timer }
  let seq = 0;
  const reply = (id, chunk) => {
    const w = waiting.get(id);
    if (!w) return;
    clearTimeout(w.timer); // the app is answering; a long answer is fine
    w.res.write(JSON.stringify(chunk) + "\n");
    if (chunk?.done) {
      waiting.delete(id);
      w.res.end();
    }
  };
  const srv = http.createServer((req, res) => {
    // Web pages can reach 127.0.0.1 too, but they send an Origin and can't read the secret.
    if (req.headers.origin || req.headers.authorization !== `Bearer ${token}`) return res.writeHead(403).end();
    const kind = { "/ask": "ask", "/models": "models" }[req.url ?? ""];
    if (req.method !== "POST" || !kind) return res.writeHead(404).end();
    let body = "";
    req.on("data", (d) => (body += d).length > 2_000_000 && req.destroy());
    req.on("end", () => {
      let payload;
      try {
        payload = JSON.parse(body || "{}");
      } catch {
        return res.writeHead(400).end();
      }
      const id = `c${++seq}`;
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      const timer = setTimeout(() => reply(id, { error: "Stjarna isn't ready yet. Try again in a moment.", done: true }), 20_000);
      waiting.set(id, { res, timer });
      // Ctrl+C in the terminal stops the answer.
      res.on("close", () => waiting.delete(id) && (clearTimeout(timer), send("cli:stop", id)));
      send("cli:ask", id, kind, payload);
    });
  });
  srv.listen(0, "127.0.0.1", () => fs.writeFileSync(file, JSON.stringify({ port: /** @type {import("node:net").AddressInfo} */ (srv.address()).port, token }), { mode: 0o600 }));
  return { reply, close: () => srv.close() };
}

/** Puts `stjarna` (and `moonlightc`, its first name) on the PATH: Windows already lists this folder for every user, so no settings change. */
export function installCommand() {
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA) return;
  const dir = path.join(process.env.LOCALAPPDATA, "Microsoft", "WindowsApps");
  const cli = path.join(process.resourcesPath, "app.asar.unpacked", "src", "cli.mjs");
  const text = `@echo off\r\nsetlocal\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${process.execPath}" "${cli}" %*\r\n`;
  try {
    if (!fs.existsSync(dir)) return;
    for (const name of ["stjarna.cmd", "moonlightc.cmd"]) {
      const target = path.join(dir, name);
      if (!fs.existsSync(target) || fs.readFileSync(target, "utf8") !== text) fs.writeFileSync(target, text);
    }
  } catch {}
}
