// Turns what lessons.mjs filmed into the website's files: one film and poster per lesson, the screenshots, and the
// home page's film, cut from the lessons. Usage: node scripts/demo/encode.mjs <folder> (needs ffmpeg).
// Prints the step times for src/components/site/lessons.ts and the chapter times for src/components/site/pages.ts.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2]);
const pub = path.resolve("public");
const ffmpeg = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const x264 = ["-c:v", "libx264", "-preset", "medium", "-g", "30", "-movflags", "+faststart", "-an"];
const size = (w, h) => `fps=30,scale=${w}:${h}:flags=lanczos,format=yuv420p`;
const steps = (l) => JSON.parse(fs.readFileSync(path.join(dir, l, "steps.json"), "utf8"));
const length = (f) => +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString();

for (const l of fs.readdirSync(dir)) {
  const list = path.join(dir, l, "frames.txt");
  if (!fs.existsSync(list)) continue;
  const film = path.join(pub, "learn", `${l}.mp4`);
  const start = Math.max(0, steps(l)[0] - 0.5); // skip the page loading
  ffmpeg("-f", "concat", "-safe", "0", "-i", list, "-ss", String(start), "-vf", size(1280, 800), "-crf", "24", ...x264, film);
  ffmpeg("-sseof", "-0.3", "-i", film, "-frames:v", "1", "-c:v", "libwebp", "-quality", "80", path.join(pub, "learn", `${l}.webp`));
  console.log(l, steps(l).map((x, i) => (i ? +(x - start).toFixed(2) : 0)).join(" "));
}
for (const f of fs.readdirSync(path.join(dir, "shots"))) {
  if (f.startsWith("failed")) continue;
  ffmpeg("-i", path.join(dir, "shots", f), "-vf", "scale=1280:800:flags=lanczos", "-c:v", "libwebp", "-quality", "82", path.join(pub, "shots", f.replace(".png", ".webp")));
}

// The home page's film: asking, the effort bar, Orbit's calendar, then building an app.
const cuts = [["connect", 3], ["effort", 0], ["orbit", 1], ["code", 1]];
let t = 0;
const parts = cuts.map(([l, from], i) => {
  const part = path.join(dir, `part${i}.mp4`);
  ffmpeg("-f", "concat", "-safe", "0", "-i", path.join(dir, l, "frames.txt"), "-ss", String(steps(l)[from]), "-vf", size(1920, 1200), "-crf", "21", ...x264, part);
  console.log("chapter", l, t.toFixed(1));
  t += length(part);
  return part;
});
fs.writeFileSync(path.join(dir, "parts.txt"), parts.map((p) => `file '${p.replaceAll("\\", "/")}'`).join("\n"));
const demo = path.join(pub, "demo", "moonlightc-demo.mp4");
ffmpeg("-f", "concat", "-safe", "0", "-i", path.join(dir, "parts.txt"), "-c", "copy", "-movflags", "+faststart", demo);
ffmpeg("-ss", String(length(parts[0]) - 0.4), "-i", demo, "-frames:v", "1", "-q:v", "3", path.join(pub, "demo", "poster.jpg"));
console.log("total", t.toFixed(1));
