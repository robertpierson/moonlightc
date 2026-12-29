// AI computer use on this PC. Safety rules (SPEC §8): every session is approved here in a native dialog, a visible
// overlay shows while it runs, Ctrl+Alt+Shift+M stops everything, sessions time out, destructive steps ask first,
// and every action is written to an audit log.
import robot from "@jitsi/robotjs";
import { setHeld } from "./health.mjs";
import { app, BrowserWindow, desktopCapturer, dialog, screen } from "electron";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { decide, levelFor, RISK_WORDS, riskOf } from "./safety.mjs";

const TIMEOUT_MS = 15 * 60_000;
const SHOT_WIDTH = 1280;
export const PANIC = "Control+Alt+Shift+M";

let session; // { id, task, startedAt, timer }
let overlay;
let listeners = new Set();

const auditFile = () => path.join(app.getPath("userData"), "computer-audit.jsonl");
function audit(action, detail = {}) {
  const entry = { at: new Date().toISOString(), session: session?.id ?? null, action, ...detail };
  fs.appendFileSync(auditFile(), JSON.stringify(entry) + "\n");
}

export function readAudit(limit = 200) {
  try {
    return fs.readFileSync(auditFile(), "utf8").trim().split("\n").slice(-limit).reverse().map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

const state = () => (session ? { active: true, task: session.task, startedAt: session.startedAt, endsAt: session.startedAt + TIMEOUT_MS } : { active: false });
const emit = () => listeners.forEach((fn) => fn(state()));
export const onState = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const status = state;

function showOverlay() {
  const { bounds } = screen.getPrimaryDisplay();
  overlay = new BrowserWindow({ ...bounds, frame: false, transparent: true, alwaysOnTop: true, focusable: false, skipTaskbar: true, hasShadow: false, resizable: false, webPreferences: { sandbox: true } });
  overlay.setIgnoreMouseEvents(true);
  overlay.setAlwaysOnTop(true, "screen-saver");
  overlay.loadURL(
    "data:text/html;charset=utf-8," +
      encodeURIComponent(`<!doctype html><html><body style="margin:0;height:100vh;box-sizing:border-box;border:4px solid #8fa8ff;background:transparent;font-family:system-ui">
<div style="position:fixed;top:0;left:50%;transform:translateX(-50%);background:#0f1736;color:#dfe4f0;padding:6px 14px;border-radius:0 0 10px 10px;font-size:13px">
MoonlightC AI is using this PC · press Ctrl+Alt+Shift+M to stop</div></body></html>`),
  );
}

export function stop(reason = "stopped") {
  if (!session) return;
  clearTimeout(session.timer);
  audit("session.end", { reason });
  session = undefined;
  overlay?.destroy();
  overlay = undefined;
  emit();
}

// Bypass (no asking at all) works on this PC only after the person allowed it in this app's own window. The web page
// can ask for the window, never answer it.
const bypassFile = () => path.join(app.getPath("userData"), "agent-bypass.json");
export function bypassOk() {
  try {
    return JSON.parse(fs.readFileSync(bypassFile(), "utf8")).on === true;
  } catch {
    return false;
  }
}
export async function allowBypass(parent) {
  if (bypassOk()) return true;
  const { response } = await ask(parent, {
    type: "warning",
    buttons: ["Turn on Bypass", "Cancel"],
    defaultId: 1,
    cancelId: 1,
    title: "Turn on Bypass?",
    message: "Let the AI use this PC without asking, even to buy, send, delete or install?",
    detail: "Web pages and files can carry hidden instructions, and models with their refusals removed won't push back. With Bypass on, nothing stops a step like that before it runs.\n\nThe blue frame still shows while it works, and Ctrl+Alt+Shift+M still stops everything. You can turn Bypass off at any time.",
  });
  if (response !== 0) {
    audit("bypass.refused");
    return false;
  }
  fs.writeFileSync(bypassFile(), JSON.stringify({ on: true, at: new Date().toISOString() }));
  audit("bypass.on");
  return true;
}
export function bypassOff() {
  fs.rmSync(bypassFile(), { force: true });
  audit("bypass.off");
  return false;
}

// Automated tests of unpackaged builds can't click native dialogs; installed apps always ask a person.
const autoApprove = () => !app.isPackaged && process.env.MOONC_E2E_AUTO_APPROVE === "1";
const ask = (parent, opts) => (autoApprove() ? Promise.resolve({ response: 0 }) : dialog.showMessageBox(parent, opts));

/** Ask the person at this PC. Nothing runs unless they click Allow. */
export async function start(parent, task, level) {
  if (session) return true;
  // In Bypass the person already said yes to everything; the frame and the stop key still show.
  const { response } = levelFor(level, bypassOk()) === "bypass" ? { response: 0 } : await ask(parent, {
    type: "warning",
    buttons: ["Allow", "Don't allow"],
    defaultId: 1,
    cancelId: 1,
    title: "Let the AI use this PC?",
    message: "Let the AI control the mouse and keyboard on this PC?",
    detail: `Task: ${String(task).slice(0, 300)}\n\nA blue frame shows while it works. Press Ctrl+Alt+Shift+M at any time to stop it. It stops by itself after 15 minutes, and it asks before anything risky.`,
  });
  if (response !== 0) {
    audit("session.denied", { task: String(task).slice(0, 300) });
    return false;
  }
  session = { id: Date.now().toString(36), task: String(task).slice(0, 300), startedAt: Date.now(), timer: setTimeout(() => stop("timeout"), TIMEOUT_MS) };
  audit("session.start", { task: session.task });
  showOverlay();
  emit();
  return true;
}

let scale = 1; // screen pixels per screenshot pixel

async function screenshot() {
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.size; // logical (what robotjs uses)
  const w = Math.min(SHOT_WIDTH, width);
  const h = Math.round((height * w) / width);
  const [src] = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: w, height: h } });
  scale = width / w;
  return { image: src.thumbnail.toPNG().toString("base64"), width: w, height: h };
}

const KEY_ALIASES = { ctrl: "control", cmd: "command", win: "command", esc: "escape", del: "delete", return: "enter", pgup: "pageup", pgdn: "pagedown" };

/** Mouse and keyboard, in screenshot coordinates (sc = screen pixels per screenshot pixel). Shared with remote control. */
export async function runAction(a, sc) {
  const at = (x, y) => [Math.round(Number(x) * sc), Math.round(Number(y) * sc)];
  switch (a.action) {
    case "screenshot":
      break;
    case "click":
    case "double_click":
    case "right_click": {
      const [x, y] = at(a.x, a.y);
      robot.moveMouse(x, y);
      robot.mouseClick(a.action === "right_click" ? "right" : "left", a.action === "double_click");
      break;
    }
    case "move": {
      const [x, y] = at(a.x, a.y);
      robot.moveMouse(x, y);
      break;
    }
    case "type":
      robot.typeString(String(a.text ?? "").slice(0, 2000));
      break;
    case "key": {
      const parts = String(a.keys ?? "").toLowerCase().split("+").map((k) => KEY_ALIASES[k] ?? k);
      const key = parts.pop();
      robot.keyTap(key, parts);
      break;
    }
    case "scroll":
      robot.scrollMouse(0, Math.round(Number(a.amount ?? -3)) * 120);
      break;
    case "wait":
      await new Promise((r) => setTimeout(r, Math.min(5000, Number(a.ms ?? 1000))));
      break;
    default:
      throw new Error(`Unknown action ${a.action}`);
  }
}

// Raw relative mouse movement (Windows): games read these like a real mouse; moving the cursor to a spot
// doesn't turn the view, because games pull the cursor back to the middle.
let sendMove;
function rawMove(dx, dy) {
  if (process.platform !== "win32") return false;
  if (!sendMove) {
    const koffi = createRequire(import.meta.url)("koffi");
    const MOUSEINPUT = koffi.struct("MOUSEINPUT", { dx: "long", dy: "long", mouseData: "uint32", dwFlags: "uint32", time: "uint32", dwExtraInfo: "uintptr_t" });
    const INPUT = koffi.struct("INPUT", { type: "uint32", mi: MOUSEINPUT });
    const SendInput = koffi.load("user32.dll").func("unsigned int __stdcall SendInput(unsigned int cInputs, INPUT *pInputs, int cbSize)");
    const size = koffi.sizeof(INPUT);
    sendMove = (x, y) => SendInput(1, [{ type: 0, mi: { dx: x, dy: y, mouseData: 0, dwFlags: 0x0001, time: 0, dwExtraInfo: 0 } }], size);
  }
  sendMove(dx, dy);
  return true;
}

/** Game mode: hold keys and buttons, and move the mouse by an amount (for looking around in games). */
const held = new Set();
export function hold(a) {
  if (a.action === "key_down" || a.action === "key_up") {
    const key = String(a.key ?? "").toLowerCase();
    if (!/^[a-z0-9]$|^(space|enter|escape|tab|backspace|shift|control|alt|up|down|left|right|f\d{1,2})$/.test(key)) return;
    robot.keyToggle(key, a.action === "key_down" ? "down" : "up");
    if (a.action === "key_down") held.add(key);
    else held.delete(key);
  } else if (a.action === "mouse_down" || a.action === "mouse_up") {
    setHeld(a.action === "mouse_down");
    robot.mouseToggle(a.action === "mouse_down" ? "down" : "up", a.button === "right" ? "right" : "left");
  } else if (a.action === "move_by") {
    const clamp = (n) => Math.max(-400, Math.min(400, Math.round(Number(n) || 0)));
    if (!rawMove(clamp(a.dx), clamp(a.dy))) {
      const p = robot.getMousePos();
      robot.moveMouse(p.x + clamp(a.dx), p.y + clamp(a.dy));
    }
  } else if (a.action === "wheel") {
    // In notches (1 = one click of a mouse wheel); fractions scroll smoothly (touchpads), capped at 10 a step.
    const n = Math.max(-1200, Math.min(1200, Math.round((Number(a.amount) || 0) * 120)));
    if (n) robot.scrollMouse(0, n);
  }
}
/** Let go of everything (when a session ends), so no key stays stuck down. */
export function releaseAll() {
  for (const k of held) robot.keyToggle(k, "up");
  held.clear();
  setHeld(false);
  robot.mouseToggle("up", "left");
  robot.mouseToggle("up", "right");
}

/** The screen's size in the pixels the mouse uses (correct with display scaling too). */
export const screenPixels = () => robot.getScreenSize();
/** Where the pointer is now, in the same pixels. */
export const pointer = () => robot.getMousePos();
/** The color at one spot of the screen, as "rrggbb". */
export const pixelAt = (x, y) => robot.getPixelColor(x, y);

/** A screenshot as JPEG data (smaller, for streaming to another device). Returns the scale for runAction. */
export async function captureJpeg(maxWidth = 1024, quality = 55) {
  const { width, height } = screen.getPrimaryDisplay().size;
  const w = Math.min(maxWidth, width);
  const h = Math.round((height * w) / width);
  const [src] = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: w, height: h } });
  return { image: src.thumbnail.toJPEG(quality).toString("base64"), width: w, height: h, scale: width / w };
}

/** Run one action and return a fresh screenshot, if the person's permission level allows it. */
export async function act(parent, a) {
  if (!session) throw new Error("No computer-use session is running. It may have been stopped or timed out.");
  const level = levelFor(a.level, bypassOk());
  const verdict = decide(level, a);
  const risk = riskOf(a);
  const what = risk ? RISK_WORDS[risk] : "change something";
  if (verdict === "deny" || verdict === "block") {
    audit("step.refused", { step: a.action, level, risk });
    return {
      denied: true,
      blocked: verdict === "block",
      note:
        level === "plan"
          ? "Plan first is on: don't act yet. Look, then write a short numbered plan for the person to approve."
          : verdict === "block"
            ? `Auto blocked this step because it would ${what}. Find another way, or stop and say what's left for the person.`
            : `This permission level doesn't allow a step that would ${what}. Say what's left for the person to do.`,
    };
  }
  if (verdict === "ask") {
    const { response } = await ask(parent, {
      type: risk ? "warning" : "question",
      buttons: ["Allow this step", "Stop"],
      defaultId: 1,
      cancelId: 1,
      title: risk ? "Risky step" : "Allow this step?",
      message: risk ? `The AI wants to ${what}.` : `The AI wants to ${a.action.replace("_", " ")}${a.action === "type" ? ` "${String(a.text ?? "").slice(0, 60)}"` : a.action === "key" ? ` ${a.keys}` : ""}.`,
      detail: `${a.reason ? `Why: ${String(a.reason).slice(0, 300)}\n` : ""}Step: ${JSON.stringify({ ...a, reason: undefined, level: undefined }).slice(0, 400)}`,
    });
    audit("step.confirm", { step: a.action, allowed: response === 0, level });
    if (response !== 0) {
      stop("user refused a step");
      return { stopped: true, note: "The person stopped the session instead of allowing that step." };
    }
  }
  await runAction(a, scale);
  audit("step", { step: a.action, x: a.x, y: a.y, keys: a.keys, chars: a.text ? String(a.text).length : undefined, level });
  await new Promise((r) => setTimeout(r, a.action === "screenshot" ? 0 : 400));
  return screenshot();
}
