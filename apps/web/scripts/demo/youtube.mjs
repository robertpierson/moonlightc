// Films the YouTube videos: the real app, a voice that runs on this computer, captions and a thumbnail.
// Usage, from apps/web: node scripts/demo/youtube.mjs <out folder> <voice model folder> [video,video]
// Needs what lessons.mjs needs, plus ffmpeg and uv. Writes <out>/<video>.mp4, .srt, .jpg and .txt (title and text to paste).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { VIDEOS } from "./videos.mjs";

const [out, voices, only] = process.argv.slice(2);
const BASE = process.env.BASE ?? "http://localhost:3000";
const W = 960;
const H = 540;
const work = path.join(out, "work");
fs.mkdirSync(work, { recursive: true });
const run = (cmd, ...a) => execFileSync(cmd, a, { stdio: ["ignore", "pipe", "inherit"] }).toString();
const star = `data:image/webp;base64,${fs.readFileSync("public/icons/star.webp").toString("base64")}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in every page: a pointer you can follow, and full-screen cards for the parts that are words. */
function stage() {
  addEventListener("DOMContentLoaded", () => {
    const css = document.createElement("style");
    css.textContent = `nextjs-portal{display:none}
      #yt-dot{position:fixed;z-index:2147483647;left:-40px;top:0;width:22px;height:22px;margin:-3px 0 0 -4px;pointer-events:none;filter:drop-shadow(0 1px 2px rgb(20 30 60/.45))}
      #yt-ring{position:fixed;z-index:2147483646;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2.5px solid #24405f;pointer-events:none;opacity:0}
      #yt-ring.go{animation:yt-ring .45s ease-out}
      @keyframes yt-ring{from{opacity:.9;transform:scale(.3)}to{opacity:0;transform:scale(1.25)}}
      #yt-card{position:fixed;inset:0;z-index:2147483645;background:#dfeaf4;color:#1b2f47;display:grid;align-content:center;padding:0 84px;font-family:var(--font-geist-sans),system-ui,sans-serif}
      body:has(#yt-card) #yt-dot{opacity:0}
      body:has(#yt-card) iframe{visibility:hidden}
      #yt-card img{width:54px;margin-bottom:22px}
      #yt-card h1{font-size:54px;line-height:1.06;letter-spacing:-.03em;font-weight:600;max-width:15ch;margin:0;text-wrap:balance}
      #yt-card p,#yt-card li{font-size:25px;line-height:1.4;margin:0}
      #yt-card p{margin-top:18px;max-width:34ch}
      #yt-card ol,#yt-card ul{margin:26px 0 0;padding:0;list-style:none;display:grid;gap:12px}
      #yt-card table{margin-top:26px;border-collapse:collapse;font-size:24px}
      #yt-card td{padding:11px 44px 11px 0;border-top:1.5px solid #b9cbdc}
      #yt-note{position:fixed;left:18px;bottom:76px;z-index:2147483644;background:#1b2f47;color:#fff;font:500 14px var(--font-geist-sans),system-ui;padding:7px 13px;border-radius:8px}`;
    document.head.append(css);
    const dot = document.createElement("div");
    dot.id = "yt-dot";
    dot.innerHTML = '<svg viewBox="0 0 22 22"><path d="M4 3l13.5 7.2-6 1.6-2.8 5.7z" fill="#fff" stroke="#1b2f47" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const ring = Object.assign(document.createElement("div"), { id: "yt-ring" });
    document.body.append(dot, ring);
    addEventListener("mousemove", (e) => Object.assign(dot.style, { left: `${e.clientX}px`, top: `${e.clientY}px` }), true);
    addEventListener("mousedown", (e) => {
      Object.assign(ring.style, { left: `${e.clientX}px`, top: `${e.clientY}px` });
      ring.classList.remove("go");
      void ring.offsetWidth;
      ring.classList.add("go");
    }, true);
  });
}

function tools(page) {
  let at = [W / 2, H / 2];
  const move = async (x, y) => {
    const n = Math.max(12, Math.round(Math.hypot(x - at[0], y - at[1]) / 14));
    const [x0, y0] = at;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const s = t * t * (3 - 2 * t);
      await page.mouse.move(x0 + (x - x0) * s, y0 + (y - y0) * s);
      await wait(12);
    }
    at = [x, y];
  };
  const to = async (loc) => {
    await loc.waitFor();
    await loc.evaluate((e) => {
      const r = e.getBoundingClientRect();
      if (r.top < 60 || r.bottom > innerHeight - 60) e.scrollIntoView({ block: "center", behavior: "smooth" });
    });
    await wait(650);
    const b = await loc.boundingBox();
    await move(b.x + Math.min(b.width / 2, 120), b.y + b.height / 2);
  };
  const click = async (loc) => {
    await to(loc);
    await wait(180);
    await page.mouse.down();
    await wait(60);
    await page.mouse.up();
    await wait(350);
  };
  return {
    page, wait, move, to, click,
    go: async (url) => {
      await page.goto(BASE + url);
      await page.mouse.move(...at);
    },
    type: async (loc, text) => {
      await click(loc);
      await loc.pressSequentially(text, { delay: 32 });
    },
    box: () => page.getByLabel("Message", { exact: true }),
    card: (html) => page.evaluate(([html, star]) => {
      document.getElementById("yt-card")?.remove();
      document.activeElement?.blur(); // a card over an app preview that is being typed in never got filmed
      const c = Object.assign(document.createElement("div"), { id: "yt-card", innerHTML: `<img src="${star}" alt="">${html}` });
      document.body.append(c);
    }, [html, star]),
    uncard: () => page.evaluate(() => document.getElementById("yt-card")?.remove()),
    note: (text, corner = "") => page.evaluate(([text, corner]) => {
      document.getElementById("yt-note")?.remove();
      if (text) document.body.append(Object.assign(document.createElement("div"), { id: "yt-note", textContent: text, style: corner }));
    }, [text, corner]),
  };
}

const stamp = (s) => new Date(s * 1000).toISOString().slice(11, 23).replace(".", ",");
/** Captions of at most two short lines, spread over the time a line is spoken. */
function captions(text, from, length) {
  const parts = [];
  for (const word of text.split(" ")) {
    const last = parts.at(-1);
    if (last && (last + " " + word).length <= 74 && !/[.?!]$/.test(last)) parts[parts.length - 1] += " " + word;
    else parts.push(word);
  }
  let t = from;
  return parts.map((p) => {
    const start = t;
    t += (length * p.length) / parts.reduce((n, x) => n + x.length, 0);
    return [start, t, p];
  });
}

const browser = await chromium.launch({ channel: "chromium", headless: true });
for (const v of VIDEOS.filter((v) => !only || only.split(",").includes(v.id))) {
  const dir = path.join(work, v.id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "lines.json"), JSON.stringify(v.scenes.map((s) => s.say)));
  run("uv", "run", "-q", "--python", "3.12", "--with", "kokoro-onnx", "--with", "soundfile", "scripts/demo/voice.py", voices, path.join(dir, "lines.json"), dir);
  const lengths = JSON.parse(fs.readFileSync(path.join(dir, "lengths.json"), "utf8"));

  const context = await browser.newContext({ viewport: { width: v.width ?? W, height: ((v.width ?? W) * 9) / 16 }, deviceScaleFactor: 2, colorScheme: "light" });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(stage);
  const t = tools(page);
  await v.setup(t);
  await t.card(v.opening);
  const cdp = await context.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = `f${String(frames.length).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W * 2, maxHeight: H * 2 });
  await wait(500);
  const marks = [];
  for (const [i, s] of v.scenes.entries()) {
    const start = Date.now();
    marks.push(start / 1000);
    try {
      await s.do?.(t);
    } catch (e) {
      await page.screenshot({ path: path.join(out, `failed-${v.id}-${i}.png`) });
      console.log(`FAILED ${v.id} scene ${i}: ${e.message.split("\n")[0]}`);
    }
    await wait(Math.max(0, start + (lengths[i] + 0.45) * 1000 - Date.now()));
  }
  const end = Date.now() / 1000 + 0.6;
  await cdp.send("Page.stopScreencast");
  await context.close();

  const t0 = frames[0].t;
  // One picture for every thirtieth of a second. ffmpeg rounds the lengths in a list of pictures, and seconds add up.
  for (let n = 0, i = 0; n / 30 < end - t0; n++) {
    while (frames[i + 1]?.t - t0 <= n / 30) i++;
    fs.linkSync(path.join(dir, frames[i].file), path.join(dir, `v${String(n).padStart(5, "0")}.jpg`));
  }
  const at = marks.map((m) => Math.max(0, m - t0));
  const cues = v.scenes.flatMap((s, i) => captions(s.say, at[i], lengths[i]));
  fs.writeFileSync(path.join(out, `${v.id}.srt`), cues.map(([a, b, x], i) => `${i + 1}\n${stamp(a)} --> ${stamp(b)}\n${x}\n`).join("\n"));
  const wavs = v.scenes.flatMap((_, i) => ["-i", path.join(dir, `${i}.wav`)]);
  const mix = v.scenes.map((_, i) => `[${i + 1}]adelay=${Math.round(at[i] * 1000)}[a${i}]`).join(";") + `;${v.scenes.map((_, i) => `[a${i}]`).join("")}amix=inputs=${v.scenes.length}:normalize=0,loudnorm=I=-15:TP=-1.5,aresample=48000[a]`;
  run("ffmpeg", "-v", "error", "-y", "-framerate", "30", "-i", path.join(dir, "v%05d.jpg"), ...wavs, "-filter_complex", `${mix};[0:v]scale=1920:1080:flags=lanczos,format=yuv420p[v]`, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", path.join(out, `${v.id}.mp4`));

  // The thumbnail: few words, big, next to the real screen.
  const thumb = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const shot = `data:image/webp;base64,${fs.readFileSync(`public/${v.shot}.webp`).toString("base64")}`;
  await thumb.goto(`${BASE}/contact`);
  await thumb.evaluate(([words, shot, star, side]) => {
    document.body.innerHTML = `<div style="position:fixed;inset:0;z-index:99;overflow:hidden;background:#fbe9b4;color:#1b2f47;font-family:var(--font-geist-sans),system-ui">
      <div style="position:absolute;left:650px;top:90px;width:700px;height:700px;border-radius:22px;box-shadow:0 24px 60px rgb(60 60 40/.28);background:url(${shot}) ${side} 0/auto 100% #fff"></div>
      <div style="position:absolute;left:60px;top:60px;display:flex;align-items:center;gap:16px;font-size:38px;font-weight:600"><img src="${star}" style="width:58px">Stjarna</div>
      <div style="position:absolute;left:60px;bottom:64px;width:560px;font-size:92px;line-height:.98;letter-spacing:-.045em;font-weight:700">${words}</div></div>`;
  }, [v.thumb, shot, star, v.side ?? "100%"]);
  await wait(400);
  await thumb.screenshot({ path: path.join(out, `${v.id}.jpg`), type: "jpeg", quality: 92 });
  await thumb.close();
  const chapters = v.scenes.map((s, i) => s.chapter && `${stamp(i ? at[i] : 0).slice(3, 8)} ${s.chapter}`).filter(Boolean);
  fs.writeFileSync(path.join(out, `${v.id}.txt`), `TITLE\n${v.title}\n\nDESCRIPTION\n${v.about}\n\n${chapters.join("\n")}\n\n${v.tail}\n\nTAGS\n${v.tags}\n`);
  console.log(`${v.id}: ${(end - t0).toFixed(0)} s, ${frames.length} frames`);
}
await browser.close();
