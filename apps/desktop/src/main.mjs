import { app, BrowserWindow, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, nativeImage, Notification, powerMonitor, powerSaveBlocker, safeStorage, screen, session, shell, Tray } from "electron";
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as computer from "./computer.mjs";
import * as remote from "./remote.mjs";
import { folderFor, readFiles, writeFiles } from "./code-folder.mjs";
import * as storage from "./storage.mjs";
import * as credentialBox from "./credential-box.mjs";
import { homeFolder } from "./home-folder.mjs";
import * as health from "./health.mjs";
import { findExports } from "./exports.mjs";
import { scanKeys } from "./keyscan.mjs";
import { hardware } from "./hardware.mjs";
import * as ollama from "./ollama.mjs";
import * as engine from "./engine.mjs";
import * as projects from "./projects.mjs";
import * as terminals from "./terminals.mjs";
import { installCommand, startCliHost } from "./cli-host.mjs";
import * as updater from "./updater.mjs";
import { startBrowserMcp } from "./browser-mcp.mjs";
import { repoBringBack, repoCommit, repoDiff, repoPutAside, repoStatus } from "./repo.mjs";
import { moveFromOldName } from "./rename.mjs";
import { APP_ID, fixShortcuts } from "./shortcuts.mjs";
import { extensionFolder, extensionLink, linkExtension, syncExtension } from "./extension.mjs";
import { gel, gelOf, isBlur, setGel } from "./glass.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const devURL = process.env.MOONC_DEV_URL; // e.g. http://localhost:3000 while developing
let appURL = devURL;
let server;
let win;
/** Windows opened with New window. `win` stays the main one: it lives in the tray and does the background work. */
const extras = new Set();
/** The window you used last, where links coming back from the browser go. */
let front;
let quick;
let mini;
let tray;
let quitting = false;

// Test runs get their own data folder, so they never touch (or collide with) an installed copy that's running.
// They also run without a visible window or tray icon, so they never look like a second Stjarna on the screen.
const testRun = !app.isPackaged && !!process.env.MOONC_E2E_USER_DATA;
// The app was called MoonlightC first. Your chats, keys and settings stay in that folder.
// Has to be set before any window opens (see shortcuts.mjs).
if (process.platform === "win32" && app.isPackaged) app.setAppUserModelId(APP_ID);
app.setPath("userData", testRun ? String(process.env.MOONC_E2E_USER_DATA) : path.join(app.getPath("appData"), "MoonlightC"));
// Admin mode: Windows doesn't pass the usual "already running" message from a normal program to Stjarna running as
// administrator, so that copy also listens on this PC (random port + secret, in a file in your own app folder).
const relayFile = () => path.join(app.getPath("userData"), "instance.json");
const secondCopy = !app.requestSingleInstanceLock();
// Only the copy that stays. A copy about to quit could tear the watchdog down mid-load, which crashes that copy.
if (!secondCopy && !process.argv.includes("--quit")) health.guard({ packaged: app.isPackaged && !testRun });
if (secondCopy) {
  try {
    const { port, token } = JSON.parse(fs.readFileSync(relayFile(), "utf8"));
    const s = net.connect(port, "127.0.0.1", () => s.end(JSON.stringify({ token, argv: process.argv })));
    s.on("error", () => app.quit());
    s.on("close", () => app.quit());
  } catch {
    app.quit();
  }
  setTimeout(() => app.quit(), 3000);
} else if (process.argv.includes("--quit")) app.quit();
app.setAsDefaultProtocolClient("moonlightc");

// Diagnostics: selftest.json in the app folder asks for a one-time screen-capture test at the next start (optionally
// with extra Chromium switches); results go to selftest-result.json. Only someone who can write to this folder can ask.
const selftestFile = path.join(app.getPath("userData"), "selftest.json");
let selftest;
try {
  selftest = JSON.parse(fs.readFileSync(selftestFile, "utf8"));
  fs.rmSync(selftestFile, { force: true });
  // Only feature on/off switches: this app may run with administrator rights, and other switches can run programs.
  for (const [k, v] of Object.entries(selftest.switches ?? {}))
    if ((k === "enable-features" || k === "disable-features") && /^[A-Za-z0-9,]{1,300}$/.test(String(v))) app.commandLine.appendSwitch(k, String(v));
} catch (e) {
  // Startup note for the self-test (what the app saw), next to it.
  try {
    fs.writeFileSync(path.join(app.getPath("userData"), "selftest-boot.txt"), `${new Date().toISOString()} ${selftestFile}: ${e?.code ?? e?.message ?? e}`);
  } catch {}
}

async function runSelftest() {
  const out = { at: new Date().toISOString(), switches: selftest.switches ?? {}, admin: await isAdmin(), steps: [], results: {} };
  const save = () => fs.writeFileSync(path.join(app.getPath("userData"), "selftest-result.json"), JSON.stringify(out, null, 2));
  const step = (m) => (out.steps.push(m), save());
  const within = (ms, pr) => Promise.race([pr, new Promise((_, no) => setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms))]);
  try {
    step("start");
    const ses = session.fromPartition("selftest");
    ses.setDisplayMediaRequestHandler((req, cb) =>
      desktopCapturer.getSources({ types: ["screen"] }).then(([s]) => cb(s ? { video: s, ...(req.audioRequested && process.platform === "win32" ? { audio: "loopback" } : {}) } : {}), () => cb({})),
    );
    const [src] = await within(15000, desktopCapturer.getSources({ types: ["screen"] }));
    step(`sources: ${src ? src.id : "none"}`);
    const page = path.join(app.getPath("userData"), "selftest.html");
    fs.writeFileSync(page, "<p>test</p>");
    const w = new BrowserWindow({ show: false, webPreferences: { session: ses, backgroundThrottling: false } });
    await within(15000, w.loadFile(page));
    step("page loaded");
    out.results = await within(90000, w.webContents.executeJavaScript(`(async () => {
      const r = {};
      const frames = async (s) => {
        const a = new RTCPeerConnection(), b = new RTCPeerConnection();
        a.onicecandidate = (e) => e.candidate && b.addIceCandidate(e.candidate);
        b.onicecandidate = (e) => e.candidate && a.addIceCandidate(e.candidate);
        b.addTransceiver("video", { direction: "recvonly" });
        const got = new Promise((res) => (b.ontrack = res));
        const o = await b.createOffer(); await b.setLocalDescription(o); await a.setRemoteDescription(o);
        s.getVideoTracks().forEach((t) => a.addTrack(t, s));
        const ans = await a.createAnswer(); await a.setLocalDescription(ans); await b.setRemoteDescription(ans);
        await got; await new Promise((res) => setTimeout(res, 2500));
        let f = 0; (await b.getStats()).forEach((x) => { if (x.type === "inbound-rtp" && x.kind === "video") f = x.framesDecoded; });
        a.close(); b.close(); return f;
      };
      const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("no answer in " + ms / 1000 + " s")), ms))]);
      const tryIt = async (name, get) => {
        try { const s = await within(10000, get()); r[name] = "ok, " + (await within(10000, frames(s))) + " frames in 2.5 s"; s.getTracks().forEach((t) => t.stop()); }
        catch (e) { r[name] = "FAIL " + e.name + ": " + e.message; }
        await new Promise((res) => setTimeout(res, 800));
      };
      await tryIt("displayMedia", () => navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: false }));
      await tryIt("displayMedia+sound", () => navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: true }));
      await tryIt("desktopSource", () => navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: "desktop", chromeMediaSourceId: ${JSON.stringify(src?.id ?? "")} } } }));
      return r;
    })()`));
    step("done");
    w.destroy();
  } catch (e) {
    out.error = String(e?.message ?? e);
  }
  save();
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = /** @type {net.AddressInfo} */ (s.address());
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });

const portFree = (port) =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.listen(port, "127.0.0.1", () => s.close(() => resolve(true)));
  });

// Chats and settings live in the browser storage of http://127.0.0.1:<port>, so the port must stay the same from one
// launch to the next. Reuse the saved one; pick (and save) a new one only if it's taken.
/** A server left running by a crash or forced close keeps our port (and with it this PC's sign-in and data). End it. */
async function endLeftoverServer() {
  const file = path.join(app.getPath("userData"), "server.pid");
  let port;
  try {
    port = JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "port.json"), "utf8")).port;
  } catch {
    return;
  }
  // Only if our port really is answering as Stjarna (never touch an unrelated process that reused the ID).
  const ours = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest`, { signal: AbortSignal.timeout(1500) })
    .then((r) => r.json())
    .then((m) => ["Stjarna", "MoonlightC"].includes(m?.name)) // the old name, right after the update that renamed it
    .catch(() => false);
  if (!ours) return;
  let pid;
  try {
    pid = Number(fs.readFileSync(file, "utf8"));
  } catch {
    return;
  }
  try {
    process.kill(pid, 0);
  } catch {
    return; // already gone
  }
  try {
    process.kill(pid);
  } catch {}
  for (let i = 0; i < 40; i++) {
    try {
      process.kill(pid, 0);
    } catch {
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function stablePort() {
  await endLeftoverServer();
  const file = path.join(app.getPath("userData"), "port.json");
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, "utf8")).port;
  } catch {}
  for (const p of [saved, 47821]) if (Number.isInteger(p) && (await portFree(p))) return keep(p);
  return keep(await freePort());
  function keep(p) {
    if (p !== saved) fs.writeFileSync(file, JSON.stringify({ port: p }));
    return p;
  }
}

/** Start the bundled Next.js server (the same app as the website) on a private localhost port. */
async function startServer() {
  const root = app.isPackaged ? path.join(process.resourcesPath, "app-server") : path.join(here, "..", "app-server");
  const entry = path.join(root, "apps", "web", "server.js");
  if (!fs.existsSync(entry)) throw new Error(`Missing app server at ${entry}. Run "pnpm bundle-web" first.`);
  const port = await stablePort();
  server = spawn(process.execPath, [entry], {
    cwd: path.dirname(entry),
    env: { ...process.env, MOONC_E2E_AUTO_APPROVE: app.isPackaged ? "" : (process.env.MOONC_E2E_AUTO_APPROVE ?? ""), MOONC_MCP_ALLOWLIST: mcpAllowlist(), MOONC_FILE_GRANTS: fileGrants(), MOONC_FILE_AUDIT: fileAudit(), NODE_PATH: path.join(root, "deps", ".pnpm", "node_modules"), ELECTRON_RUN_AS_NODE: "1", PORT: String(port), HOSTNAME: "127.0.0.1", MOONC_DESKTOP: "1", NODE_ENV: "production" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  server.stderr.on("data", (d) => console.error("[server]", String(d).trim()));
  // If the app server stops, start it again on the same port (the window and remote control keep working).
  server.once("exit", (code) => {
    if (quitting) return;
    health.log(`app server stopped (${code}); restarting`);
    setTimeout(() => startServer().catch((e) => health.log(`app server restart failed: ${e?.message ?? e}`)), 1000);
  });
  fs.writeFileSync(path.join(app.getPath("userData"), "server.pid"), String(server.pid));
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    const ok = await fetch(url + "/manifest.webmanifest").then((r) => r.ok).catch(() => false);
    if (ok) return url;
    await new Promise((r) => setTimeout(r, 150));
  }
  server.removeAllListeners("exit");
  server.kill();
  throw new Error("The app server didn't start.");
}

function lockDown(w) {
  // Only our own pages load inside the window; every other link opens in the user's browser.
  const isOurs = (u) => u.startsWith(appURL);
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  w.webContents.on("will-navigate", (e, url) => {
    if (!isOurs(url)) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  w.webContents.session.setPermissionRequestHandler((_wc, permission, cb) => cb(["media", "clipboard-sanitized-write", "notifications", "fullscreen", "pointerLock"].includes(permission)));
}

// --hidden: start in the tray (used when starting with Windows, and after quiet updates).
const startHidden = process.argv.includes("--hidden") || updater.cameBackQuietly();
const webPreferences = { preload: path.join(here, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false };

// Clear window (Settings > Appearance): your desktop shows through Stjarna. Windows only lets a window be see-through
// from the moment it's made, so a change opens a new window in the same place and closes the old one. The page tints itself so text stays readable.
const clearFile = () => path.join(app.getPath("userData"), "clear-window.json");
const clearOn = () => process.platform === "win32" && fs.existsSync(clearFile());
function clearBlur() {
  try {
    const { blur } = JSON.parse(fs.readFileSync(clearFile(), "utf8"));
    return isBlur(blur) ? blur : "strong";
  } catch {
    return "strong";
  }
}
/** Off, light or strong, on every open window. False, and off from then on, when this PC can't blur. */
async function setClearBlur(blur) {
  if (!clearOn() || !isBlur(blur)) return false;
  const done = (await Promise.all([win, ...extras].filter((w) => !w.isDestroyed()).map((w) => setGel(w, blur)))).every(Boolean);
  if (clearOn()) fs.writeFileSync(clearFile(), JSON.stringify({ blur: done ? blur : "off" }));
  return done;
}
/** @type {Electron.BrowserWindowConstructorOptions} */
const CLEAR_WINDOW = { transparent: true, frame: false, titleBarStyle: "hidden", titleBarOverlay: { color: "#00000000", symbolColor: "#8b93a7", height: 36 }, backgroundColor: "#00000000" };

function createWindow(page = "/app", show = !testRun && !startHidden, extra = false) {
  const clear = clearOn();
  const w = new BrowserWindow({
    width: 1280, height: 840, minWidth: 360, minHeight: 500, backgroundColor: "#152230", title: "Stjarna", icon: windowIcon(), autoHideMenuBar: true, show,
    ...(clear && CLEAR_WINDOW),
    webPreferences: { ...webPreferences, backgroundThrottling: false, additionalArguments: [clear && "--moonc-clear", extra && "--moonc-extra"].filter(Boolean) },
  });
  if (extra) extras.add(w);
  else win = w;
  w.on("focus", () => (front = w));
  if (clear) gel(w, health.log, clearBlur());
  lockDown(w);
  const loaded = w.loadURL(appURL + page).catch(() => {});
  health.watchWindow(w);
  w.on("session-end", () => health.skipKeeper());
  // Settings has unsaved changes: ask instead of silently refusing to quit. Never with a blocking box (that froze the
  // whole app, remote control included, until someone at the PC clicked it), and never while the window is hidden.
  let discard = false;
  let closing = false;
  w.webContents.on("will-prevent-unload", (e) => {
    if (testRun || discard || !w.isVisible()) return e.preventDefault();
    const wasQuitting = quitting;
    quitting = false;
    dialog
      .showMessageBox(w, { type: "question", buttons: [wasQuitting ? "Quit and discard" : "Discard", "Cancel"], defaultId: 1, cancelId: 1, title: "Unsaved changes", message: "You have unsaved changes in Settings. Discard them?" })
      .then(({ response }) => {
        if (response !== 0) return void (closing = false);
        discard = true;
        if (wasQuitting) {
          quitting = true;
          app.quit();
        } else if (closing) w.close();
        else w.webContents.reload();
      });
  });
  if (extra) {
    let sure = false;
    w.on("close", (e) => {
      closing = true;
      if (quitting || sure || testRun || !inUse(w.webContents)) return;
      // Its terminals and Claude Code would have nowhere to show, so they stop with it.
      e.preventDefault();
      dialog
        .showMessageBox(w, { type: "question", buttons: ["Stop it and close", "Cancel"], defaultId: 1, cancelId: 1, title: "Something is still running", message: "Closing this window stops its terminals and Claude Code. Close it?" })
        .then(({ response }) => {
          closing = sure = response === 0;
          if (sure) w.close();
        });
    });
    const contents = w.webContents;
    w.on("closed", () => {
      extras.delete(w);
      if (front === w) front = undefined;
      stopWork(contents);
    });
    return { w, loaded };
  }
  w.on("close", (e) => {
    // Closing the window keeps Stjarna in the tray (so the hotkey still works). Quit from the tray menu.
    // With Always on, the X does nothing: the window stays open.
    if (!quitting) {
      e.preventDefault();
      if (!health.keepRunning()) w.hide();
    }
  });
  // Always on also means the window is open after a restart, without taking focus from whatever you're doing.
  if (!testRun && !show && startHidden && page === "/app" && health.keepRunning()) w.showInactive();
  return { w, loaded };
}

const lastUsed = () => (front && !front.isDestroyed() ? front : win);
/** The window a page is asking from, so its questions show on top of it. */
const windowOf = (e) => BrowserWindow.fromWebContents(e.sender) ?? win;

/** Another Stjarna window beside the ones open, on that chat if one is named. They share chats, keys and settings. */
function newWindow(chatId) {
  if (!win) return;
  const from = lastUsed().getNormalBounds();
  const { w } = createWindow(typeof chatId === "string" && /^[\w-]{1,80}$/.test(chatId) ? `/app?chat=${chatId}` : "/app", false, true);
  w.setBounds({ ...from, x: from.x + 32, y: from.y + 32 });
  if (!testRun) w.show();
}

/** Claude Code, a terminal, the AI using this PC, or a device controlling it. */
const inUse = (sender) =>
  [...claudeRuns.values()].some((c) => !sender || c.sender === sender) ||
  terminals.count(sender) > 0 ||
  (computer.status().active && (!sender || computerBy === sender)) ||
  (!sender && remote.state().some((s) => s.tiers.some((t) => t !== "chat")));
/** Stops what one window (or every window) has running. */
function stopWork(sender) {
  for (const c of claudeRuns.values()) if (!sender || c.sender === sender) stopClaude(c.child);
  if (!sender || computerBy === sender) computer.stop("window closed");
  terminals.killAll(sender);
}
/** The page whose AI is using this PC. */
let computerBy;

/** Clear on or off, right away: new windows load out of sight, take the old ones' places, then the old ones go. */
async function setClear(on, asker) {
  if (on === clearOn()) return true;
  // The page that shows this work is about to close, so it must not carry on where nobody can see or stop it.
  if (inUse()) {
    const { response } = await dialog.showMessageBox(asker, { type: "question", buttons: ["Stop it and switch", "Cancel"], defaultId: 1, cancelId: 1, title: "Something is still running", message: "Changing Clear window stops your terminals, Claude Code and remote control. Switch now?" });
    if (response !== 0) return false;
  }
  if (on) fs.writeFileSync(clearFile(), "{}");
  else fs.rmSync(clearFile(), { force: true });
  const swaps = [win, ...extras].map((old) => {
    const next = createWindow(old === asker ? "/app?open=settings&section=appearance" : "/app", false, extras.has(old));
    next.w.setBounds(old.getNormalBounds());
    return { old, ...next };
  });
  await Promise.race([Promise.all(swaps.map((s) => s.loaded)), new Promise((r) => setTimeout(r, 10_000))]);
  // The one you're looking at comes up last, on top.
  for (const { old, w } of swaps.sort((a, b) => Number(a.old === asker) - Number(b.old === asker))) {
    if (old.isDestroyed() || !old.isVisible()) continue;
    if (old.isMaximized()) w.maximize();
    w.show();
  }
  stopWork();
  remote.end(undefined, "window changed");
  for (const { old } of swaps) if (!old.isDestroyed()) old.destroy();
  return true;
}

function toggleQuickAsk() {
  if (quick && !quick.isDestroyed()) {
    if (quick.isVisible()) quick.hide();
    else {
      quick.show();
      quick.focus();
    }
    return;
  }
  quick = new BrowserWindow({ width: 720, height: 520, frame: false, alwaysOnTop: true, skipTaskbar: true, show: false, backgroundColor: "#152230", webPreferences: { ...webPreferences, additionalArguments: ["--moonc-extra"] } });
  lockDown(quick);
  quick.loadURL(appURL + "/app?quick=1");
  quick.once("ready-to-show", () => quick.show());
  quick.on("blur", () => quick.hide());
}

// The small panel from the tray icon (status, remote control, shortcuts). Sits next to the icon; closes on click-away.
function toggleMini() {
  if (mini && !mini.isDestroyed() && mini.isVisible()) return mini.hide();
  if (!mini || mini.isDestroyed()) {
    mini = new BrowserWindow({ width: 340, height: 580, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, show: false, backgroundColor: "#152230", webPreferences });
    lockDown(mini);
    mini.loadURL(appURL + "/mini");
    mini.on("blur", () => mini.hide());
    mini.once("ready-to-show", showMini);
    return;
  }
  showMini();
}
function showMini() {
  const t = tray.getBounds();
  const area = screen.getDisplayNearestPoint({ x: t.x, y: t.y }).workArea;
  const [w, h] = mini.getSize();
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  mini.setPosition(clamp(Math.round(t.x + t.width / 2 - w / 2), area.x + 8, area.x + area.width - w - 8), clamp(t.y - h - 8, area.y + 8, area.y + area.height - h - 8));
  mini.show();
  mini.focus();
}

function iconPath() {
  return path.join(here, "..", "build", "icon.png");
}

/** Windows draws this at its real size in the taskbar preview of a minimized window: at 512 px only a corner of the logo showed. */
function windowIcon() {
  const icon = nativeImage.createFromPath(iconPath());
  return process.platform === "win32" ? icon.resize({ width: 48, height: 48, quality: "best" }) : icon;
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(here, "..", "build", "tray.png")).resize({ width: 16, height: 16, quality: "best" }));
  tray.setToolTip("Stjarna");
  trayMenu();
  tray.on("click", toggleMini);
}
function trayMenu() {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open Stjarna", click: () => (win.show(), win.focus()) },
      { label: "New window", click: () => newWindow() },
      { label: "Quick ask (Alt+Space)", click: toggleQuickAsk },
      { type: "separator" },
      // With "Always on", closing means it comes straight back.
      { label: health.keepRunning() ? "Restart Stjarna" : "Quit Stjarna", click: () => app.quit() },
    ]),
  );
}

// Local MCP commands run only after the user approves the exact command line in a native dialog.
const mcpAllowlist = () => path.join(app.getPath("userData"), "mcp-commands.json");
const readAllowlist = () => {
  try {
    return JSON.parse(fs.readFileSync(mcpAllowlist(), "utf8"));
  } catch {
    return [];
  }
};

// Folders the AI may use. Only the native folder picker adds one; the local server reads this file on every call.
const fileGrants = () => path.join(app.getPath("userData"), "file-grants.json");
const fileAudit = () => path.join(app.getPath("userData"), "file-audit.jsonl");
const readGrants = () => {
  try {
    return JSON.parse(fs.readFileSync(fileGrants(), "utf8"));
  } catch {
    return [];
  }
};

// ---------- Bridge handlers (see preload.cjs). Every handler checks the sender is one of our windows. ----------
/** Answers the page that asked, unless its window has closed since. */
const tell = (e, ...a) => !e.sender.isDestroyed() && e.sender.send(...a);
const handle = (channel, fn) =>
  ipcMain.handle(channel, (e, ...args) => {
    if (!e.senderFrame?.url.startsWith(appURL)) throw new Error("Not allowed.");
    return fn(e, ...args);
  });

ipcMain.on("version", (e) => (e.returnValue = app.getVersion()));
handle("hardware", () => hardware());
handle("keys:scan", () => scanKeys());
handle("mcp:approve", async (e, command, args) => {
  command = String(command);
  args = Array.isArray(args) ? args.map(String) : [];
  const list = readAllowlist();
  if (list.some((x) => x.command === command && JSON.stringify(x.args) === JSON.stringify(args))) return true;
  const { response } = await dialog.showMessageBox(windowOf(e), {
    type: "warning",
    buttons: ["Allow", "Cancel"],
    defaultId: 1,
    cancelId: 1,
    title: "Allow a local connector?",
    message: "Let Stjarna run this program on your computer?",
    detail: `${[command, ...args].join(" ")}

Only allow programs you trust. The AI will be able to use the tools this program offers, and you choose per tool whether it must ask first.`,
  });
  if (response !== 0) return false;
  fs.writeFileSync(mcpAllowlist(), JSON.stringify([...list, { command, args }]));
  return true;
});
handle("files:grants", () => readGrants());
handle("files:grant", async (e) => {
  // Tests can't click the native picker; unpackaged test runs may name the folder instead.
  const testDir = !app.isPackaged && process.env.MOONC_E2E_GRANT_DIR;
  const r = testDir ? { canceled: false, filePaths: [testDir] } : await dialog.showOpenDialog(windowOf(e), { title: "Choose a folder the AI can use", properties: ["openDirectory"] });
  if (r.canceled || !r.filePaths[0]) return readGrants();
  const folder = fs.realpathSync.native(r.filePaths[0]);
  if (folder === path.parse(folder).root) {
    await dialog.showMessageBox(windowOf(e), { type: "warning", message: "Pick a specific folder, not a whole drive." });
    return readGrants();
  }
  const list = readGrants().filter((g) => g !== folder);
  fs.writeFileSync(fileGrants(), JSON.stringify([...list, folder]));
  return [...list, folder];
});
handle("files:revoke", (_e, folder) => {
  const list = readGrants().filter((g) => g !== String(folder));
  fs.writeFileSync(fileGrants(), JSON.stringify(list));
  fs.writeFileSync(trustedFile(), JSON.stringify(readTrusted().filter((g) => g !== String(folder))));
  return list;
});
// The folder a chat with Claude Code works in. A project can bring its own programs (Git filters and hooks, Claude Code
// hooks and connectors), and in this mode Claude Code doesn't ask about that itself. So neither git nor Claude Code
// starts in a folder until the person said they trust it, in a window the page can't press.
const trustedFile = () => path.join(app.getPath("userData"), "trusted-folders.json");
const readTrusted = () => {
  try {
    return JSON.parse(fs.readFileSync(trustedFile(), "utf8"));
  } catch {
    return [];
  }
};
const picked = (folder) => {
  if (!readGrants().includes(String(folder)) || !readTrusted().includes(String(folder))) throw new Error("Pick this folder again first.");
  return String(folder);
};
handle("repo:trust", async (e, folder) => {
  folder = String(folder);
  if (!readGrants().includes(folder)) throw new Error("Pick this folder again first.");
  if (readTrusted().includes(folder)) return true;
  // Tests can't press a native window.
  if (app.isPackaged || process.env.MOONC_E2E_AUTO_APPROVE !== "1") {
    const { response } = await dialog.showMessageBox(windowOf(e), {
      type: "warning",
      buttons: ["Trust this folder", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      title: "Trust this folder?",
      message: "Do you trust the project in this folder?",
      detail: `${folder}\n\nClaude Code will read and change files here. A project can also bring its own programs that start by themselves. Only trust your own projects or ones from people you know.`,
    });
    if (response !== 0) return false;
  }
  fs.writeFileSync(trustedFile(), JSON.stringify([...readTrusted(), folder]));
  return true;
});
handle("repo:status", (_e, folder) => repoStatus(picked(folder)));
handle("repo:diff", (_e, folder, file) => repoDiff(picked(folder), file));
handle("repo:commit", (_e, folder, files, message) => repoCommit(picked(folder), files, message));
handle("repo:putAside", (_e, folder, files) => repoPutAside(picked(folder), files));
handle("repo:bringBack", (_e, folder) => repoBringBack(picked(folder)));
// Chat exports (ChatGPT, Claude) already in the usual download places. The page can only read one this just found.
const exportFolders = () => [app.getPath("downloads"), app.getPath("desktop"), app.getPath("documents")];
handle("exports:find", () => findExports(exportFolders()).map(({ id, name }) => ({ id, name })));
handle("exports:read", (_e, id) => {
  const f = findExports(exportFolders()).find((x) => x.id === id);
  return f ? fs.promises.readFile(f.file) : null;
});
handle("files:audit", () => {
  try {
    return fs.readFileSync(fileAudit(), "utf8").trim().split("\n").slice(-100).reverse().map((l) => JSON.parse(l));
  } catch {
    return [];
  }
});
handle("ollama:status", () => ollama.status());
handle("ollama:install", (e) => ollama.install((pct, stage) => tell(e, "ollama:install-progress", pct, stage)));
handle("ollama:start", () => ollama.start());
handle("ollama:stop", () => ollama.stop());
// Stjarna's own engine for models on this PC (llama.cpp), so local models don't need Ollama.
handle("engine:status", () => engine.status());
handle("engine:install", (e) => engine.install((pct, stage) => tell(e, "engine:install-progress", pct, stage)));
handle("engine:models", () => engine.models().then((l) => l.map(({ id, name, size, source }) => ({ id, name, size, source }))));
handle("engine:ensure", (_e, id) => engine.ensure(String(id)));
handle("engine:stop", () => engine.stop());
handle("engine:fit", (_e, size) => engine.fit(Number(size) || 0));
handle("engine:size", (_e, name) => engine.resolveSize(String(name)));
handle("engine:download", (e, name) => engine.downloadModel(String(name), (p) => tell(e, "engine:download-progress", p)));
handle("engine:cancel", (_e, name) => engine.cancelDownload(String(name)));
handle("engine:remove", (_e, id) => engine.removeModel(String(id)));
handle("computer:start", (e, task, level) => {
  computerBy = e.sender;
  return computer.start(windowOf(e), task, level);
});
handle("computer:bypass", () => computer.bypassOk());
handle("computer:allowBypass", (e) => computer.allowBypass(windowOf(e)));
handle("computer:bypassOff", () => computer.bypassOff());
handle("computer:stop", () => computer.stop("stopped in the app"));
handle("computer:act", (e, a) => computer.act(windowOf(e), a ?? {}));
handle("computer:status", () => computer.status());
handle("computer:audit", () => computer.readAudit());
computer.onState((st) => BrowserWindow.getAllWindows().forEach((w) => !w.isDestroyed() && w.webContents.send("computer:state", st)));
remote.onState((st) => BrowserWindow.getAllWindows().forEach((w) => !w.isDestroyed() && w.webContents.send("remote:state", st)));
handle("device:info", () => remote.deviceInfo());
handle("remote:connect", (_e, client, tiers, where, account) => remote.connect(win, client, tiers, where, account));
handle("remote:places", () => remote.places());
handle("remote:setPlaces", (_e, p) => remote.setPlaces(p));
handle("remote:end", (_e, clientId, reason) => remote.end(clientId ?? undefined, reason ? String(reason).slice(0, 80) : undefined));
handle("remote:allowed", (_e, clientId, tier) => remote.allowed(String(clientId), String(tier)));
handle("remote:frame", (_e, clientId) => remote.frame(String(clientId)));
// Screen video (and, on Windows, its sound) for remote control: only right after a connected device with
// "see the screen" asked (see remote.mjs). Set up on first use; touching the session at startup slows relaunches.
let displayHandler = false;
handle("remote:allowStream", (_e, clientId) => {
  const ok = remote.allowStream(String(clientId));
  if (!displayHandler) {
    displayHandler = true;
    session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
      if (!remote.takeStreamGrant()) return cb({});
      desktopCapturer.getSources({ types: ["screen"] }).then(
        ([screen]) => cb(screen ? { video: screen, ...(req.audioRequested && process.platform === "win32" ? { audio: "loopback" } : {}) } : {}),
        () => cb({}),
      );
    });
  }
  return ok;
});
handle("remote:input", (_e, clientId, a) => remote.input(String(clientId), a));
// PC storage (storage.mjs): settings only from this PC's own window; the rest checks the device's session.
handle("storage:settings", () => storage.settings());
handle("storage:setSettings", (_e, next) => storage.setSettings(next));
handle("storage:openFolder", () => storage.openFolder());
handle("storage:list", (_e, clientId, rel) => storage.list(String(clientId), rel));
handle("storage:mkdir", (_e, clientId, rel, name) => storage.mkdir(String(clientId), rel, name));
handle("storage:remove", (_e, clientId, rel) => storage.remove(String(clientId), rel));
handle("storage:rename", (_e, clientId, rel, name) => storage.rename(String(clientId), rel, name));
handle("storage:begin", (_e, clientId, rel, name, size) => storage.begin(String(clientId), rel, name, size));
handle("storage:write", (_e, clientId, id, offset, data) => storage.write(String(clientId), id, offset, data));
handle("storage:finish", (_e, clientId, id) => storage.finish(String(clientId), id));
handle("storage:cancel", (_e, clientId, id) => storage.cancel(String(clientId), id));
handle("storage:stat", (_e, clientId, rel) => storage.stat(String(clientId), rel));
handle("storage:read", (_e, clientId, rel, offset, length) => storage.read(String(clientId), rel, offset, length));
remote.onState((st) => storage.dropClients(st.map((x) => x.clientId)));
handle("remote:list", (_e, clientId, dir) => remote.list(String(clientId), dir));
handle("remote:read", (_e, clientId, p) => remote.read(String(clientId), p));
handle("remote:write", (_e, clientId, dir, name, data) => remote.write(String(clientId), dir, name, data));
handle("remote:exec", (_e, clientId, command, cwd) => remote.exec(String(clientId), command, cwd));
handle("remote:state", () => remote.state());
handle("remote:grants", () => remote.grants());
handle("remote:revoke", (_e, clientId) => remote.revoke(String(clientId)));
handle("remote:audit", () => remote.readAudit());
handle("remote:power", (_e, clientId, what) => remote.power(String(clientId), String(what)));
handle("remote:status", () => remote.status());
handle("remote:note", (_e, clientId, text) => remote.note(String(clientId), text));
handle("remote:clipboardGet", (_e, clientId) => remote.clipboardGet(String(clientId)));
handle("remote:clipboardSet", (_e, clientId, text) => remote.clipboardSet(String(clientId), text));
handle("remote:openUrl", (_e, clientId, url) => remote.openUrl(String(clientId), url));
// Your current Windows wallpaper, for Customize > Background ("Use my desktop wallpaper"). Only that one file is read.
handle("system:wallpaper", async () => {
  if (process.platform !== "win32") return null;
  const set = await regValue("HKCU\\Control Panel\\Desktop", "WallPaper");
  const candidates = [set, path.join(app.getPath("appData"), "Microsoft", "Windows", "Themes", "TranscodedWallpaper")].filter(Boolean);
  for (const file of candidates) {
    try {
      const st = fs.statSync(file);
      if (!st.isFile() || st.size > 60 * 1024 * 1024) continue;
      const ext = path.extname(file).toLowerCase();
      const type = { ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".bmp": "image/bmp" }[ext] ?? "image/jpeg";
      return { type, data: fs.readFileSync(file).toString("base64") };
    } catch {}
  }
  return null;
});

// Windows changes that need administrator rights: one Windows "Yes" prompt, then they run hidden.
const elevated = (script) =>
  new Promise((done) => {
    if (process.platform !== "win32") return done({ ok: false, error: "This works on Windows." });
    const enc = Buffer.from(script, "utf16le").toString("base64");
    execFile("powershell.exe", ["-NoProfile", "-Command", `try { Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','${enc}'; exit 0 } catch { exit 1 }`], { windowsHide: true }, (err) =>
      done(err ? { ok: false, error: "Windows didn't allow it (the Yes prompt was closed)." } : { ok: true }),
    );
  });
// Wake-on-LAN on the network adapters, and no "fast startup" (it stops a PC that's off from hearing the wake signal).
handle("setup:wake", () =>
  elevated(`Get-NetAdapter -Physical | ForEach-Object { Set-NetAdapterPowerManagement -Name $_.Name -WakeOnMagicPacket Enabled -ErrorAction SilentlyContinue; powercfg /deviceenablewake "$($_.InterfaceDescription)" }
Set-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power' -Name HiberbootEnabled -Value 0 -Type DWord
New-Item 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU' -Force | Out-Null
Set-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU' -Name NoAutoRebootWithLoggedOnUsers -Value 1 -Type DWord
Set-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings' -Name ActiveHoursStart -Value 6 -Type DWord
Set-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\WindowsUpdate\\UX\\Settings' -Name ActiveHoursEnd -Value 0 -Type DWord`),
);

// Admin mode (opt-in): Stjarna starts with administrator rights at sign-in (a scheduled task, no prompt), and Windows'
// "Yes"/PIN prompts show on the normal screen instead of the locked-off secure one. Then a remote session can see those
// prompts and answer them (you type your own PIN), and the terminal runs as administrator.
const isAdmin = () => new Promise((done) => (process.platform !== "win32" ? done(false) : execFile("net.exe", ["session"], { windowsHide: true }, (err) => done(!err))));
// On while the start-as-administrator task exists (even if this copy happens to run normally).
const adminTask = () => new Promise((done) => (process.platform !== "win32" ? done(false) : execFile("schtasks.exe", ["/query", "/tn", "MoonlightC"], { windowsHide: true }, (err) => done(!err))));
handle("setup:adminStatus", async () => ({ admin: (await isAdmin()) || (await adminTask()) }));
// What's already set up (reading these needs no administrator rights).
const regValue = (key, name) =>
  new Promise((done) =>
    process.platform !== "win32" ? done("") : execFile("reg.exe", ["query", key, "/v", name], { windowsHide: true }, (err, out) => done(err ? "" : (String(out).match(/REG_\w+[ \t]+(.*\S)/)?.[1] ?? ""))),
  );
handle("setup:status", async () => ({
  away: (await regValue("HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU", "NoAutoRebootWithLoggedOnUsers")) === "0x1",
  autoSignIn: (await regValue("HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon", "AutoAdminLogon")) === "1",
  pinHelper: credentialBox.installed(),
}));
// Typing into Windows' own PIN box from another device: one "Yes" at this PC to turn it on or off.
handle("setup:pinHelper", async (_e, on) => {
  if (!on) credentialBox.closeBox();
  const r = await elevated(on ? credentialBox.installScript() : credentialBox.removeScript());
  if (!r.ok) return r;
  return credentialBox.installed() === !!on ? r : { ok: false, error: on ? "Windows couldn't finish setting it up." : "Windows couldn't finish removing it." };
});
handle("setup:admin", async (_e, on) => {
  const exe = process.execPath;
  const r = await elevated(
    on
      ? `$a = New-ScheduledTaskAction -Execute '${exe}' -Argument '--hidden'
$t = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$p = New-ScheduledTaskPrincipal -UserId $env:USERNAME -RunLevel Highest -LogonType Interactive
$s = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName MoonlightC -Action $a -Trigger $t -Principal $p -Settings $s -Force | Out-Null
Set-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -Name PromptOnSecureDesktop -Value 0 -Type DWord
Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile','-Command','Start-Sleep 6; Start-ScheduledTask -TaskName MoonlightC'`
      : `Unregister-ScheduledTask -TaskName MoonlightC -Confirm:$false -ErrorAction SilentlyContinue
Set-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -Name PromptOnSecureDesktop -Value 1 -Type DWord`,
  );
  if (!r.ok) return r;
  // The scheduled task starts Stjarna instead (with admin rights); Windows' normal startup entry would start a second copy.
  app.setLoginItemSettings({ openAtLogin: !on, args: ["--hidden"] });
  if (on) setTimeout(() => (quitting = true, app.quit()), 500);
  // Back to normal rights now: Explorer starts the new copy (as you, not as administrator) once this one has closed.
  else {
    spawn("powershell.exe", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", `Start-Sleep 3; Start-Process explorer.exe -ArgumentList '"${exe}"'`], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    setTimeout(() => ((quitting = true), app.quit()), 500);
  }
  return r;
});

// Sign in to Windows by itself: allows password sign-in again, then opens Windows' own "User Accounts" box where the
// person unticks "Users must enter a user name and password" and types their password there (never seen by Stjarna).
handle("setup:autoSignIn", async () => {
  const r = await elevated(`New-Item 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\PasswordLess\\Device' -Force | Out-Null
Set-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\PasswordLess\\Device' -Name DevicePasswordLessBuildVersion -Value 0 -Type DWord`);
  if (r.ok) spawn("netplwiz.exe", [], { detached: true, stdio: "ignore" }).unref();
  return r;
});
// While remote control is on, Windows doesn't sleep, turn the screen off or lock by itself (no fake mouse moves;
// you can still sleep or lock it yourself).
let awake;
handle("settings:keepAwake", (_e, on) => {
  if (on && awake === undefined) awake = powerSaveBlocker.start("prevent-display-sleep");
  if (!on && awake !== undefined) (powerSaveBlocker.stop(awake), (awake = undefined));
});

// Your own Claude Code on this PC (the CLI you installed and signed in to). Reachable only from this app's window.
const CLAUDE = process.platform === "win32" ? "claude.cmd" : "claude";
const claudeRuns = new Map();
// Automated tests don't touch the real Claude Code unless a test asks for it (MOONC_E2E_CLAUDE=1).
// Checked at most every 10 minutes: each check starts Claude Code, and your devices ask every time they connect.
let claudeStatus;
handle("claude:status", () =>
  testRun && process.env.MOONC_E2E_CLAUDE !== "1" ? { installed: false } : claudeStatus && Date.now() - claudeStatus.at < 600_000 ? claudeStatus.value : new Promise((done) =>
    execFile(CLAUDE, ["--version"], { shell: process.platform === "win32", timeout: 20_000, windowsHide: true }, (err, out) => {
      const value = err ? { installed: false } : { installed: true, version: String(out).trim(), browser: true };
      claudeStatus = { at: Date.now(), value };
      done(value);
    }),
  ),
);
// Settings > Code permission, as Claude Code understands it (the chat can't answer its prompts mid-run):
// Auto = Claude Code acts on its own with its safety checks, Bypass = everything without asking, Ask/Plan = plan only.
const CLAUDE_PERMISSION = { auto: "auto", bypass: "bypassPermissions", plan: "plan", ask: "plan" };
// Code projects get a real folder, so Claude Code edits the project itself and the preview shows its work.
// Test copies keep them in their own temporary data folder.
const PROJECTS = homeFolder(testRun ? app.getPath("userData") : app.getPath("home"), "Projects");
handle("code:prepare", async (_e, id, name, files) => {
  const dir = folderFor(PROJECTS, id, name);
  writeFiles(dir, files);
  // The project is the truth when a run starts: text files it no longer has (an undo, a delete) go to the Recycle Bin.
  for (const p of Object.keys(readFiles(dir).files)) if (!(p in (files ?? {}))) await shell.trashItem(path.join(dir, ...p.split("/").filter(Boolean))).catch(() => {});
  return dir;
});
handle("code:collect", (_e, id, name) => readFiles(folderFor(PROJECTS, id, name)));
const PROJECT_NOTE = {
  react: "Your working folder is a Stjarna React project. Stjarna previews it itself next to the chat, straight from these files, with no dev server or npm install needed: /App.js is the entry component and /index.js mounts it. Keep the app in this folder and keep /App.js as the entry. Do not start a dev server for it.",
  static: "Your working folder is a Stjarna web page project. Stjarna previews /index.html (with the CSS and JS it links) itself next to the chat, with no dev server needed. Keep everything in this folder with /index.html as the page. Do not start a server for it.",
};
// A clean environment: settings from another Claude Code session (if Stjarna was started from one) break its login.
const claudeEnv = () => {
  const inherited = !!(process.env.CLAUDECODE || process.env.CLAUDE_CODE_SESSION_ID);
  return Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE_|CLAUDECODE$)/.test(k) && !(inherited && k === "ANTHROPIC_BASE_URL")));
};
// Claude Code's own sign-in: it opens Anthropic's page in the browser and saves the login itself. Stjarna never sees it.
let claudeSignIn;
// Your Claude plan's 5-hour and weekly limits, read with Claude Code's own sign-in (the same call its /usage makes).
// The token stays in this process; only the percentages and reset times go to the window.
// App updates: the window shows "Restart to update" once a checked installer is downloaded.
handle("update:status", () => updater.status());
// Stjarna's Chrome extension on this PC. Which tabs it may use, and what it asks about first, stays the extension's call.
handle("extension:version", () => extensionLink()?.version() ?? "");
handle("extension:call", (_e, method, params, timeout) => {
  if (!extensionLink()) throw new Error("The Chrome extension isn't connected.");
  return extensionLink().call(String(method), params, timeout);
});
handle("extension:open", () => (syncExtension(true), shell.openPath(extensionFolder())));
handle("update:check", () => updater.check());
handle("update:install", () => updater.install(() => (health.skipKeeper(), (quitting = true), app.quit())));
updater.onChange((s) => [win, ...extras].forEach((w) => w?.webContents.send("update:status", s)));

handle("claude:limits", async () => {
  try {
    const file = path.join(os.homedir(), ".claude", ".credentials.json");
    const token = JSON.parse(fs.readFileSync(file, "utf8"))?.claudeAiOauth?.accessToken;
    if (!token) return null;
    const r = await fetch("https://api.anthropic.com/api/oauth/usage", { headers: { authorization: `Bearer ${token}`, "anthropic-beta": "oauth-2025-04-20" }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const j = await r.json();
    const pick = (w) => (w && typeof w.utilization === "number" ? { used: w.utilization, resetsAt: typeof w.resets_at === "string" ? w.resets_at : undefined } : undefined);
    return { fiveHour: pick(j.five_hour), week: pick(j.seven_day), weekOpus: pick(j.seven_day_opus), weekSonnet: pick(j.seven_day_sonnet) };
  } catch {
    return null;
  }
});

handle("claude:signIn", () =>
  (claudeSignIn ??= new Promise((done) => {
    const child = spawn(CLAUDE, ["auth", "login", "--claudeai"], { cwd: app.getPath("home"), env: claudeEnv(), shell: process.platform === "win32", windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
    // Nobody finished in the browser: stop waiting. On Windows the shell's child has to go too.
    const giveUp = setTimeout(() => (process.platform === "win32" ? execFile("taskkill", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true }, () => {}) : child.kill()), 5 * 60_000);
    const end = (ok) => {
      clearTimeout(giveUp);
      claudeSignIn = undefined;
      done(ok);
    };
    child.on("error", () => end(false));
    child.on("close", (code) => end(code === 0));
  })),
);
// A reply that may use the browser tab shared through the Chrome extension: its tool calls go to the window, which
// passes them to the device where the tab is.
const browserCalls = new Map(); // callId -> done
handle("claude:toolResult", (_e, callId, result) => browserCalls.get(callId)?.(result));
const askBrowser = (sender, runId) => (name, args) =>
  new Promise((done) => {
    const callId = crypto.randomUUID();
    const finish = (r) => (clearTimeout(timer), browserCalls.delete(callId), done(r));
    const timer = setTimeout(() => finish({ error: "The browser didn't answer in time." }), 180_000);
    browserCalls.set(callId, finish);
    if (sender.isDestroyed()) return finish({ error: "The Stjarna window was closed." });
    sender.send("claude:tool", runId, callId, name, args);
  });
handle("claude:run", async (e, id, prompt, sessionId, model, effort, permission, project, browser, folder) => {
  // Web pages can hold hostile text, so a reply that reads them never runs without Claude Code's own safety checks.
  if (browser === true && permission === "bypass") permission = "auto";
  const args = ["--print", "--output-format", "stream-json", "--verbose", "--permission-mode", CLAUDE_PERMISSION[permission] ?? "auto", ...(typeof model === "string" && /^(sonnet|opus|haiku|claude-[a-z0-9-]{3,60})$/.test(model) ? ["--model", model] : []), ...(typeof effort === "string" && /^(low|medium|high|xhigh|max)$/.test(effort) ? ["--effort", effort] : []), ...(typeof sessionId === "string" && /^[\w-]{1,80}$/.test(sessionId) ? ["--resume", sessionId] : [])];
  // The message goes in on stdin, never on the command line.
  const env = claudeEnv();
  // Sites it builds show in Stjarna's own preview panel, not in another browser: dev servers that open a browser
  // by themselves (Vite, Create React App and others) read BROWSER=none, and Claude Code is told the same.
  env.BROWSER = "none";
  // Windows looks for programs in the working folder first, and a downloaded project could hold its own claude.cmd or node.exe.
  env.NoDefaultCurrentDirectoryInExePath = "1";
  let cwd = app.getPath("home");
  let note = "You are running inside the Stjarna app, not the Claude app or a terminal, so never point to their menus or slash commands. Lead with the answer and skip filler. Stjarna shows web previews itself in a panel next to the chat. When you start a dev server or a local web page, run it in the background and print its full address, for example http://localhost:5173. Never open a web browser: do not run start, open, xdg-open, explorer or a browser yourself, and do not pass --open to dev servers.";
  if (project && typeof project === "object") {
    cwd = folderFor(PROJECTS, project.id, project.name);
    note += ` ${PROJECT_NOTE[project.template] ?? PROJECT_NOTE.static}`;
  } else if (folder) {
    cwd = picked(folder);
    note += " Your working folder is the person's own project. They look at the changes and commit them in Stjarna, so do not commit or push unless they ask.";
  }
  args.push("--append-system-prompt", process.platform === "win32" ? `"${note}"` : note);
  let bridge, bridgeFile;
  if (browser === true) {
    bridge = await startBrowserMcp(askBrowser(e.sender, id));
    bridgeFile = path.join(app.getPath("userData"), `browser-${crypto.randomUUID()}.json`);
    fs.writeFileSync(bridgeFile, JSON.stringify(bridge.config), { mode: 0o600 });
    args.push("--mcp-config", process.platform === "win32" ? `"${bridgeFile}"` : bridgeFile, "--strict-mcp-config", "--allowedTools", "mcp__moonlightc");
  }
  const child = spawn(CLAUDE, args, { cwd, env, shell: process.platform === "win32", windowsHide: true });
  claudeRuns.set(id, { child, sender: e.sender });
  let rest = "";
  child.stdout.on("data", (d) => {
    const lines = (rest + d).split(/\r?\n/);
    rest = lines.pop() ?? "";
    for (const l of lines) if (l.trim()) tell(e, "claude:event", id, l);
  });
  child.stderr.on("data", (d) => tell(e, "claude:event", id, JSON.stringify({ type: "stderr", text: String(d).slice(0, 2000) })));
  child.on("close", (code) => {
    if (rest.trim()) tell(e, "claude:event", id, rest);
    tell(e, "claude:event", id, JSON.stringify({ type: "exit", code }));
    claudeRuns.delete(id);
    bridge?.close();
    if (bridgeFile) fs.rmSync(bridgeFile, { force: true });
  });
  child.stdin.end(String(prompt ?? "").slice(0, 100_000));
  return true;
});
handle("claude:stop", (_e, id) => {
  const run = claudeRuns.get(id);
  if (run) stopClaude(run.child);
  return true;
});
function stopClaude(child) {
  // On Windows it runs inside a shell, and stopping only the shell would leave Claude Code working.
  if (process.platform === "win32") execFile("taskkill", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true }, () => {});
  else child.kill();
}
// Quick connect: hand back the clipboard only when it looks like an API key (one token, no spaces).
// The built-in terminal's paste (Ctrl+V / right-click).
handle("clipboard:text", async () => String((await clipboard.readText()) ?? "").slice(0, 1_000_000));
handle("clipboard:key", async () => {
  const t = String((await clipboard.readText()) ?? "").trim();
  return /^[\w.-]{16,300}$/.test(t) ? t : null;
});
handle("remote:trusted", () => remote.trusted());
handle("remote:setTrusted", async (e, on) => {
  if (on && !testRun) {
    const { response } = await dialog.showMessageBox(windowOf(e), {
      type: "warning",
      buttons: ["Trust my devices", "Cancel"],
      defaultId: 1,
      cancelId: 1,
      title: "Allow your devices without asking?",
      message: "Your phone and other computers signed in to your account will connect without you clicking Allow here.",
      detail: "Only devices signed in to your account with two-step sign-in can connect. You still see the orange frame and a notification, everything is logged, and Ctrl+Alt+Shift+M disconnects everyone. Keep your account password and authenticator safe.",
    });
    if (response !== 0) return remote.trusted();
  }
  return remote.setTrusted(!!on);
});
handle("terminals:tools", () => terminals.tools());
handle("terminals:create", (e, opts) => terminals.create(e.sender, opts));
const on = (channel, fn) =>
  ipcMain.on(channel, (e, ...args) => {
    if (e.senderFrame?.url.startsWith(appURL)) fn(e, ...args);
  });
on("terminals:write", (_e, id, data) => terminals.write(id, data));
on("terminals:resize", (_e, id, cols, rows) => terminals.resize(id, cols, rows));
on("terminals:kill", (_e, id) => terminals.kill(id));
handle("projects:folders", () => projects.folders());
handle("projects:add", async (e) => {
  const r = await dialog.showOpenDialog(windowOf(e), { title: "Choose a folder for My AI Projects to scan", properties: ["openDirectory"] });
  return r.canceled ? projects.folders() : projects.addFolder(r.filePaths[0]);
});
handle("projects:remove", (_e, p) => projects.removeFolder(p));
handle("projects:addKnown", () => projects.addKnown());
handle("projects:scan", () => projects.scan());

// Secrets (API keys) are encrypted with the OS keychain (DPAPI / Keychain / libsecret) via safeStorage.
const secretsFile = () => path.join(app.getPath("userData"), "secrets.json");
const readSecrets = () => {
  try {
    return JSON.parse(fs.readFileSync(secretsFile(), "utf8"));
  } catch {
    return {};
  }
};
handle("secrets:get", (_e, key) => {
  const v = readSecrets()[key];
  return v ? safeStorage.decryptString(Buffer.from(v, "base64")) : null;
});
handle("secrets:set", (_e, key, value) => {
  const all = readSecrets();
  if (value == null) delete all[key];
  else all[key] = safeStorage.encryptString(value).toString("base64");
  fs.writeFileSync(secretsFile(), JSON.stringify(all), { mode: 0o600 });
});
handle("settings:get", (e) => ({ openAtLogin: app.getLoginItemSettings().openAtLogin, keepRunning: health.keepRunning(), stayAwake: health.stayAwakeOn(), clearBlur: gelOf(windowOf(e)) }));
handle("settings:stayAwake", (_e, on) => health.setStayAwake(!!on));
handle("settings:keepRunning", (_e, on) => {
  const now = health.setKeepRunning(!!on);
  if (now && !win.isVisible()) win.showInactive();
  trayMenu();
  return now;
});
handle("settings:clearWindow", (e, on) => setClear(!!on, windowOf(e)));
handle("settings:clearBlur", (_e, blur) => setClearBlur(blur));
handle("window:new", (_e, chatId) => newWindow(chatId));
const MINI_VIEWS = ["chat", "cowork", "code", "projects", "studio", "settings"];
handle("mini:open", (_e, view) => {
  mini?.hide();
  win.show();
  win.focus();
  if (MINI_VIEWS.includes(view)) win.webContents.send("deep-link", `moonlightc://open/${view}`);
});
handle("mini:quickAsk", () => {
  mini?.hide();
  toggleQuickAsk();
});
handle("mini:hide", () => mini?.hide());
handle("mini:quit", () => app.quit());
// In admin mode a scheduled task starts Stjarna; the normal startup entry would start a second copy without admin rights.
handle("settings:openAtLogin", async (_e, on) => (on && (await isAdmin()) ? undefined : app.setLoginItemSettings({ openAtLogin: !!on, args: ["--hidden"] })));
handle("open-external", (_e, url) => {
  // The one page of ours that opens in the normal browser: where a sign-in starts, so your saved Google login is there.
  const signIn = !!appURL && url.startsWith(`${new URL(appURL).origin}/api/oauth/`);
  if (!signIn && !/^https:\/\//.test(url)) throw new Error("Only https links can be opened.");
  return shell.openExternal(url);
});
handle("open-path", (_e, p, editor) => projects.openPath(p, editor));
handle("files:saveProject", async (e, name, files) => {
  const r = await dialog.showOpenDialog(windowOf(e), { title: "Choose where to save the project", properties: ["openDirectory", "createDirectory"] });
  if (r.canceled) return null;
  const folder = path.join(r.filePaths[0], String(name).replace(/[^\w\- ]+/g, "").trim() || "project");
  for (const [p, content] of Object.entries(files ?? {})) {
    const target = path.resolve(folder, String(p).replace(/^\/+/, ""));
    if (!target.startsWith(path.resolve(folder) + path.sep)) throw new Error(`Refused to write outside the project folder: ${p}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, String(content));
  }
  shell.openPath(folder);
  return folder;
});
handle("notify", (_e, title, body) => new Notification({ title, body }).show());

// ---------- Lifecycle ----------
// macOS delivers moonlightc:// links here; Windows/Linux pass them as a command-line argument (below).
let pendingLink = process.argv.find((a) => a.startsWith("moonlightc://"));
app.on("open-url", (e, url) => {
  e.preventDefault();
  if (win) lastUsed().webContents.send("deep-link", url);
  else pendingLink = url;
});
app.on("second-instance", (_e, argv) => onSecondCopy(argv));
function onSecondCopy(argv) {
  // "Stjarna.exe --quit": close cleanly (used by updates) so nothing in memory is lost.
  if (argv.includes("--quit")) return health.skipKeeper(), app.quit();
  // "Stjarna.exe --selftest": run the screen-capture self-test now (results in selftest-result.json).
  if (argv.includes("--selftest")) return void ((selftest ??= {}), runSelftest().catch(() => {}));
  if (argv.includes("--hidden")) return;
  if (argv.includes("--new-window")) return newWindow();
  if (!win) return;
  const link = argv.find((a) => a.startsWith("moonlightc://"));
  // Opened again while a window is already up (Shift+click on the taskbar, the shortcut once more): another window.
  if (!link && lastUsed()?.isVisible() && !lastUsed().isMinimized()) return newWindow();
  // A sign-in coming back from the browser belongs to the window that started it.
  const w = link ? lastUsed() : win;
  w.show();
  w.focus();
  if (link) w.webContents.send("deep-link", link);
}

async function listenForSecondCopy() {
  if (!(await isAdmin())) return fs.rmSync(relayFile(), { force: true });
  const token = crypto.randomUUID();
  const srv = net.createServer((sock) => {
    let data = "";
    sock.on("data", (d) => (data += d).length > 65_536 && sock.destroy());
    sock.on("end", () => {
      try {
        const m = JSON.parse(data);
        if (m.token === token && Array.isArray(m.argv)) onSecondCopy(m.argv.map(String));
      } catch {}
    });
    sock.on("error", () => {});
  });
  srv.listen(0, "127.0.0.1", () => fs.writeFileSync(relayFile(), JSON.stringify({ port: /** @type {import("node:net").AddressInfo} */ (srv.address()).port, token }), { mode: 0o600 }));
}

// Your work on this PC comes first: Stjarna runs below normal priority, except while it streams the screen.
const yieldCpu = () => {
  const streaming = remote.state().some((s) => s.tiers.includes("view"));
  const p = streaming ? os.constants.priority.PRIORITY_NORMAL : os.constants.priority.PRIORITY_BELOW_NORMAL;
  for (const pid of [...app.getAppMetrics().map((m) => m.pid), server?.pid].filter(Boolean))
    try {
      os.setPriority(pid, p);
    } catch {}
};

app.whenReady().then(async () => {
  if (secondCopy) return;
  listenForSecondCopy().catch(() => {});
  if (selftest) runSelftest().catch(() => {});
  if (!testRun) health.applyStayAwake();
  // MoonlightC.exe became Stjarna.exe: move what Windows remembers by the old file's path (see rename.mjs).
  if (process.platform === "win32" && app.isPackaged && !testRun)
    moveFromOldName({ exe: process.execPath, dataDir: app.getPath("userData"), elevated, setLoginItem: () => app.setLoginItemSettings({ openAtLogin: true, args: ["--hidden"] }), log: health.log }).catch((e) => health.log(`moving from the old name: ${e?.message ?? e}`));
  if (app.isPackaged && !testRun) {
    setTimeout(() => void updater.check(), 60_000);
    setInterval(() => void updater.check(), 6 * 3_600_000);
    // A downloaded update installs by itself once you've been away for 10 minutes and nothing here is in use.
    setInterval(() => {
      if (updater.status().status !== "ready" || inUse() || powerMonitor.getSystemIdleTime() < 600) return;
      health.log(`installing ${updater.status().version} while nobody is using the PC`);
      updater.install(() => (health.skipKeeper(), (quitting = true), app.quit()), true);
    }, 60_000);
    syncExtension();
    linkExtension((v) => BrowserWindow.getAllWindows().forEach((w) => !w.isDestroyed() && w.webContents.send("extension:version", v))).catch(() => {});
  }
  // So "why did it stop?" and "why did the PC sleep?" have answers next time.
  if (app.isPackaged && !testRun) {
    health.log(`started ${app.getVersion()}${startHidden ? " (hidden)" : ""}`);
    app.on("before-quit", () => health.log("quitting"));
    powerMonitor.on("suspend", () => health.log("PC going to sleep"));
    powerMonitor.on("resume", () => health.log("PC woke up"));
  }
  powerMonitor.on("lock-screen", () => remote.setLocked(true));
  powerMonitor.on("unlock-screen", () => remote.setLocked(false));
  yieldCpu();
  setInterval(yieldCpu, 30_000);
  remote.onState(yieldCpu);
  // A few tries (right after Windows starts, the PC can be slow); a box only if someone is there to see it.
  for (let i = 0; !appURL; i++) {
    try {
      appURL = await startServer();
    } catch (err) {
      health.log(`app server didn't start (try ${i + 1}): ${err?.message ?? err}`);
      if (i < 4) {
        await new Promise((r) => setTimeout(r, 10_000));
        continue;
      }
      if (!startHidden) dialog.showErrorBox("Stjarna couldn't start", String(err?.message ?? err));
      app.quit();
      return;
    }
  }
  if (process.platform === "win32" && app.isPackaged && !testRun) fixShortcuts(path.join(process.resourcesPath, "stjarna.ico"), process.execPath);
  createWindow();
  // `moonlightc` in a terminal (src/cli.mjs) asks this window, so it uses the same models and keys.
  const cli = startCliHost({ file: path.join(app.getPath("userData"), "cli.json"), send: (...a) => win && !win.isDestroyed() && win.webContents.send(...a) });
  handle("cli:reply", (_e, id, chunk) => cli.reply(id, chunk));
  if (app.isPackaged && !testRun) installCommand();
  if (!testRun) createTray();
  // Right-click Stjarna on the taskbar: New window.
  if (process.platform === "win32" && app.isPackaged && !testRun) app.setUserTasks([{ program: process.execPath, arguments: "--new-window", iconPath: process.execPath, iconIndex: 0, title: "New window", description: "Open another Stjarna window" }]);
  if (app.isPackaged && !testRun) health.keeperReady();
  if (pendingLink) win.webContents.once("did-finish-load", () => setTimeout(() => win.webContents.send("deep-link", pendingLink), 1500));
  if (!globalShortcut.register("Alt+Space", toggleQuickAsk)) console.warn("Alt+Space is taken by another app.");
  // One panic key for everything that can control this PC: AI computer use and remote sessions.
  globalShortcut.register(computer.PANIC, () => {
    computer.stop("panic hotkey");
    remote.end(undefined, "panic hotkey");
  });
});

app.on("before-quit", () => {
  void engine.stop();
  quitting = true;
  computer.stop("app closed");
  terminals.killAll();
  server?.kill();
  // Write chats and settings (page storage) to disk before the process ends.
  session.defaultSession.flushStorageData();
});
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => {});
