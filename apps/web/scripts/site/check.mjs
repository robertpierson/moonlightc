// Opens every page of the built plain-files website, on a computer and on a phone, and lists anything broken.
// Usage: node scripts/site/check.mjs <folder that holds stjarna/> [folder for pictures]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "@playwright/test";

const [root, shots] = process.argv.slice(2).map((p) => path.resolve(p));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain" };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const at = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
let bad = 0;
const say = (...a) => (bad++, console.log(...a));
await Promise.all(
  [["desktop", 1200, 800], ["phone", 375, 812]].map(async ([name, width, height]) => {
    const page = await browser.newPage({ viewport: { width, height } });
    let on = "";
    page.on("pageerror", (e) => say(name, on, "error:", e.message.slice(0, 160)));
    page.on("response", (r) => r.status() >= 400 && r.url().startsWith(at) && say(name, on, r.status(), r.url().slice(at.length)));
    const seen = new Set(["/stjarna/"]);
    for (on of seen) {
      await page.goto(at + on, { waitUntil: "load" });
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 700) (scrollTo(0, y), await new Promise((ok) => setTimeout(ok, 40)));
      });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 0) say(name, on, "is", wide, "px too wide");
      for (const h of await page.$$eval("a[href]", (as) => as.map((a) => a.href))) {
        const u = new URL(h);
        if (u.origin !== at) continue;
        if (!u.pathname.startsWith("/stjarna/")) say(name, on, "links outside the site:", u.pathname);
        else if (!path.extname(u.pathname)) seen.add(u.pathname);
      }
      if (shots) await page.screenshot({ path: path.join(shots, `${name}${on.replaceAll("/", "-")}.png`), fullPage: on === "/stjarna/" });
    }
    console.log(name, seen.size, "pages");
  }),
);
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
