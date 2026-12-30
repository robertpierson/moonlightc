// The direct line between this app and Stjarna's Chrome extension, on this PC only. Chrome can't be called from outside,
// so the extension asks "anything for me?" and the answer waits until there is something.
//
// Who may join: every start makes a new key and writes it, with the port, into the extension's own folder. Web pages
// can't read that folder, so they can't join. The app proves it knows the key before the extension sends it, so another
// program that took over an old port learns nothing. What the extension may touch stays its own decision (the "Use the
// tab I'm on" switch, and its own windows for risky steps).
import crypto from "node:crypto";
import http from "node:http";

const METHODS = new Set(["tabs", "read", "click", "type", "scroll", "navigate", "levels", "allowBypass", "bypassOff", "end"]);
const HOLD_MS = 20_000; // Chrome stops an extension that is quiet for 30 seconds
const GONE_MS = 5_000;
const MAX = 8 * 1024 * 1024;

export const proof = (key, nonce) => crypto.createHmac("sha256", key).update(String(nonce)).digest("hex");
const same = (a, b) => {
  const [x, y] = [a, b].map((v) => crypto.createHash("sha256").update(String(v)).digest());
  return crypto.timingSafeEqual(x, y);
};

/** onChange gets the extension's version when it connects, and "" when it's gone. */
export async function startExtensionLink({ onChange = (_version) => {}, holdMs = HOLD_MS, goneMs = GONE_MS } = {}) {
  const key = crypto.randomBytes(32).toString("hex");
  const calls = new Map(); // id -> { resolve, reject, timer }
  let queue = [];
  let parked; // the extension's open question
  let who = ""; // one browser at a time: the first one in keeps the line
  let version = "";
  let leaving;

  const hangUp = () => {
    who = "";
    if (version) onChange((version = ""));
    queue = [];
    for (const c of calls.values()) (clearTimeout(c.timer), c.reject(new Error("The browser extension went away.")));
    calls.clear();
  };
  const flush = () => {
    if (!parked || !queue.length) return;
    const { res, timer } = parked;
    parked = undefined;
    clearTimeout(timer);
    res.end(JSON.stringify(queue.splice(0)));
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const stop = (code) => res.writeHead(code).end();
    if (req.method === "GET" && url.pathname === "/hello") return res.end(proof(key, url.searchParams.get("n")));
    if (req.method !== "POST" || !same(req.headers.authorization, `Bearer ${key}`)) return stop(403);
    const from = String(req.headers["x-client"] ?? "");
    if (who && who !== from) return stop(409);
    let text = "";
    let body;
    try {
      for await (const d of req) if ((text += d).length > MAX) return stop(413);
      body = JSON.parse(text || "{}");
    } catch {
      return stop(400);
    }
    if (url.pathname === "/done") {
      const c = calls.get(body.id);
      calls.delete(body.id);
      if (c) (clearTimeout(c.timer), body.error ? c.reject(new Error(String(body.error))) : c.resolve(body.result));
      return res.end();
    }
    if (url.pathname !== "/next") return stop(404);
    clearTimeout(leaving);
    who = from;
    if (!version) onChange((version = String(body.version ?? "?").slice(0, 20)));
    parked?.res.end("[]");
    parked = { res, timer: setTimeout(() => ((parked = undefined), res.end("[]")), holdMs) };
    // It asks again right after every answer. When it doesn't, the browser was closed.
    res.on("close", () => {
      if (parked?.res === res) (clearTimeout(parked.timer), (parked = undefined));
      clearTimeout(leaving);
      if (!parked) leaving = setTimeout(hangUp, goneMs);
    });
    flush();
  });
  await new Promise((ok, no) => server.once("error", no).listen(0, "127.0.0.1", () => ok(undefined)));

  return {
    port: /** @type {import("node:net").AddressInfo} */ (server.address()).port,
    key,
    version: () => version,
    call: (method, params, timeoutMs = 180_000) =>
      new Promise((resolve, reject) => {
        if (!METHODS.has(method)) return reject(new Error("Unknown request."));
        if (!version) return reject(new Error("The Chrome extension isn't connected."));
        const id = crypto.randomUUID();
        const timer = setTimeout(() => (calls.delete(id), reject(new Error("The browser extension didn't answer."))), Math.min(Number(timeoutMs) || 180_000, 180_000));
        calls.set(id, { resolve, reject, timer });
        queue.push({ id, method, params: params ?? {} });
        flush();
      }),
    close: () => {
      clearTimeout(leaving);
      hangUp();
      server.close();
      server.closeAllConnections();
    },
  };
}
