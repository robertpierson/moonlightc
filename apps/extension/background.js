import { pageAgent } from "./page.js";
import { decide, levelFor, refusal } from "./levels.js";

// Which tabs the person shared, and when each was last used. Sharing ends after 15 idle minutes.
const IDLE_MS = 15 * 60 * 1000;
const GROUP = "Stjarna";
const state = { shared: new Map(), working: false }; // shared: tabId -> lastUsed; working: an answer is being written

async function load() {
  const { shared = {} } = await chrome.storage.session.get("shared");
  state.shared = new Map(Object.entries(shared).map(([k, v]) => [Number(k), v]));
}
const save = () => chrome.storage.session.set({ shared: Object.fromEntries(state.shared) });
const ready = load();

// Clicking the toolbar icon opens the chat beside the page.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// An extension loaded from a folder isn't updated by Chrome. When the PC app puts a newer version in that folder, start
// again from it, but never while the side panel is open or a tab is in use.
async function useNewVersion() {
  const onDisk = await fetch(chrome.runtime.getURL("manifest.json"), { cache: "no-store" }).then((r) => r.json()).catch(() => undefined);
  if (!onDisk || onDisk.version === chrome.runtime.getManifest().version) return;
  await ready;
  const open = await chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] });
  if (!open.length && !state.shared.size) chrome.runtime.reload();
}
useNewVersion();

// The direct line to the Stjarna app on this PC (apps/desktop/src/extension-link.mjs). The app writes link.json into this
// extension's folder: its port and a key only this extension can read. The app may ask for exactly what Stjarna's own web
// page may ask for, so shared tabs and the questions about risky steps work the same.
const client = crypto.randomUUID();
let linking = false;
async function link() {
  if (linking) return;
  linking = true;
  try {
    const { port, key } = await fetch(chrome.runtime.getURL("link.json"), { cache: "no-store" }).then((r) => r.json());
    const at = `http://127.0.0.1:${Number(port)}/`;
    // It has to show it knows the key before the key is sent: another program may be on that port by now.
    const nonce = crypto.randomUUID();
    const hmac = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const want = [...new Uint8Array(await crypto.subtle.sign("HMAC", hmac, new TextEncoder().encode(nonce)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    if ((await fetch(`${at}hello?n=${nonce}`).then((r) => r.text())) !== want) return;
    const post = (path, body) => fetch(at + path, { method: "POST", headers: { authorization: `Bearer ${key}`, "x-client": client }, body: JSON.stringify(body) });
    for (;;) {
      const r = await post("next", { version: chrome.runtime.getManifest().version });
      if (!r.ok) return;
      for (const { id, method, params } of await r.json())
        fromApp(method, params)
          .then((result) => post("done", { id, result }), (err) => post("done", { id, error: String(err?.message ?? err) }))
          .catch(() => {});
      // Chrome stops an extension that makes no calls to it for 30 seconds.
      await chrome.runtime.getPlatformInfo();
    }
  } catch {
    // No app on this PC, or it's closed. The alarm tries again.
  } finally {
    linking = false;
  }
}
link();
chrome.alarms.create("link", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => {
  useNewVersion();
  link();
});

/** Shared tabs sit in a blue "Stjarna" group in the tab strip. A tab you grouped yourself stays where it is. */
async function group(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.groupId !== -1) return;
  const [ours] = await chrome.tabGroups.query({ title: GROUP, windowId: tab.windowId });
  const groupId = await chrome.tabs.group({ tabIds: [tabId], ...(ours ? { groupId: ours.id } : {}) });
  await chrome.tabGroups.update(groupId, { title: GROUP, color: "blue" });
}
async function ungroup(tabId) {
  const { groupId } = await chrome.tabs.get(tabId);
  if (groupId !== -1 && (await chrome.tabGroups.get(groupId)).title === GROUP) await chrome.tabs.ungroup(tabId);
}

async function log(action, detail = {}) {
  const { audit = [] } = await chrome.storage.local.get("audit");
  audit.unshift({ at: new Date().toISOString(), action, ...detail });
  await chrome.storage.local.set({ audit: audit.slice(0, 200) });
}

// Asks in a small extension window (web pages can't cover or click it). No answer in 2 minutes means no.
const pending = new Map();
async function confirm(what, tabId, detail) {
  const tab = tabId === undefined ? null : await chrome.tabs.get(tabId).catch(() => null);
  const id = crypto.randomUUID();
  const site = detail ?? (tab?.url ? new URL(tab.url).hostname : "this tab");
  const answer = new Promise((resolve) => pending.set(id, resolve));
  const params = new URLSearchParams({ id, what, site, ...(detail ? { plain: "1" } : {}) });
  const win = await chrome.windows.create({ url: chrome.runtime.getURL(`confirm.html?${params}`), type: "popup", width: 440, height: detail ? 320 : 260, focused: true });
  const closed = (wid) => wid === win.id && pending.get(id)?.(false);
  chrome.windows.onRemoved.addListener(closed);
  const timer = setTimeout(() => pending.get(id)?.(false), 120_000);
  const allowed = await answer;
  clearTimeout(timer);
  pending.delete(id);
  chrome.windows.onRemoved.removeListener(closed);
  chrome.windows.remove(win.id).catch(() => {});
  return allowed;
}

// Bypass (no asking) works only after the person allowed it in this extension's own window.
const bypassOk = async () => (await chrome.storage.local.get("bypass")).bypass === true;
async function allowBypass() {
  if (await bypassOk()) return true;
  const yes = await confirm(
    "Let the AI use your tabs without asking?",
    undefined,
    "Even to buy, send, delete or install. Pages can carry hidden instructions, and models with their refusals removed won't push back. Alt+Shift+M still stops it, and you can turn Bypass off in Stjarna.",
  );
  if (yes) await chrome.storage.local.set({ bypass: true });
  await log(yes ? "bypass on" : "bypass refused");
  return yes;
}

/** Runs an action under the person's permission level. A step the page says is risky (or every step, at "Ask every
 * step") is run, asked about, refused or blocked as the level says, and repeated only once the person allows it. */
async function act(tabId, cmd, asked) {
  const level = levelFor(asked, await bypassOk());
  if (level === "plan") return refusal("deny", level);
  const r = await run(tabId, { ...cmd, askAll: level === "ask" });
  if (!r?.needsConfirm) return r;
  const verdict = decide(level, r.risk);
  if (verdict === "run") return run(tabId, { ...cmd, confirmed: true });
  if (verdict !== "ask") return refusal(verdict, level, r.risk);
  if (!(await confirm(r.needsConfirm, tabId))) return { denied: true, message: "The person said no." };
  return run(tabId, { ...cmd, confirmed: true });
}

const run = async (tabId, cmd) => (await chrome.scripting.executeScript({ target: { tabId }, func: pageAgent, args: [cmd] }))[0]?.result;

export async function share(tabId) {
  await ready;
  const already = state.shared.has(tabId);
  state.shared.set(tabId, Date.now());
  await save();
  if (already) return;
  await chrome.action.setBadgeText({ tabId, text: "AI" });
  await chrome.action.setBadgeBackgroundColor({ tabId, color: "#1640c4" });
  await run(tabId, { type: "banner", on: true }).catch(() => {});
  await group(tabId).catch(() => {});
  await log("share", { tabId });
}

export async function stop(tabId, reason = "stopped") {
  await ready;
  if (tabId === undefined) state.working = false;
  const ids = tabId === undefined ? [...state.shared.keys()] : [tabId];
  for (const id of ids) {
    state.shared.delete(id);
    await chrome.action.setBadgeText({ tabId: id, text: "" }).catch(() => {});
    await run(id, { type: "banner", on: false }).catch(() => {});
    await ungroup(id).catch(() => {});
  }
  await save();
  if (ids.length) await log("stop", { tabs: ids, reason });
}

/** The person said stop (switch off, a page's Stop button, the shortcut): every tab stops, and none is picked up again
 * until they turn the switch back on. So when the switch is off, nothing is shared. */
async function stopByPerson(reason) {
  await chrome.storage.local.set({ follow: false });
  await stop(undefined, reason);
}

/** The website the person is looking at, if it's one the AI may use (not Chrome's own pages, not Stjarna itself). */
async function frontTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab && /^https?:/.test(tab.url ?? "") && !isAppSite(tab.url) ? tab : undefined;
}

/** "Use the tab I'm on", from the side panel's own bar. */
async function setFollow(on) {
  if (!on) return stopByPerson("turned off");
  await chrome.storage.local.set({ follow: true });
  const tab = await frontTab();
  if (tab) await share(tab.id);
}

async function sharedTab(tabId) {
  await ready;
  for (const [id, used] of state.shared) if (Date.now() - used > IDLE_MS) await stop(id, "idle for 15 minutes");
  const id = tabId ?? [...state.shared.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (id === undefined || !state.shared.has(id)) throw new Error("No tab is shared. Ask the person to open the page, click the Stjarna icon in the toolbar and turn on \"Use the tab I'm on\".");
  state.shared.set(id, Date.now());
  await save();
  return id;
}

/** Waits for a page that started loading (after a link or an address) to finish, 10 seconds at most. */
async function settle(tabId) {
  await new Promise((r) => setTimeout(r, 300));
  for (let i = 0; i < 40; i++) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === "complete") return { title: tab.title, url: tab.url };
    await new Promise((r) => setTimeout(r, 250));
  }
  const tab = await chrome.tabs.get(tabId);
  return { title: tab.title, url: tab.url, stillLoading: true };
}

/** The blue edge on every shared tab, on while an answer is being written. */
async function setWorking(on) {
  await ready;
  state.working = on;
  for (const id of state.shared.keys()) run(id, { type: "banner", on: true, working: on }).catch(() => {});
}

async function fromApp(method, p = {}, inPanel = false) {
  if (method === "ping") return { ok: true };
  // Permission levels: what this extension allows (Bypass only after its own window said yes).
  if (method === "levels") return { levels: true, bypass: await bypassOk() };
  if (method === "allowBypass") return allowBypass();
  if (method === "bypassOff") {
    await chrome.storage.local.remove("bypass");
    await log("bypass off");
    return false;
  }
  // A message was just sent in the side panel. The tab in front becomes the one to work in, and stays it for the whole
  // answer, so switching tabs meanwhile never sends a click to the wrong page.
  if (method === "begin") {
    if (!inPanel) throw new Error("Only the side panel can do that.");
    const { follow } = await chrome.storage.local.get("follow");
    const tab = follow ? await frontTab() : undefined;
    if (tab) await share(tab.id);
    if (follow) await setWorking(true);
    return { shared: !!tab, follow: !!follow, tab: tab && { title: tab.title, url: tab.url } };
  }
  // The answer is finished.
  if (method === "end") {
    await setWorking(false);
    return { ok: true };
  }
  if (method === "tabs") {
    await sharedTab().catch(() => {});
    const tabs = await Promise.all([...state.shared.keys()].map((id) => chrome.tabs.get(id).catch(() => null)));
    return tabs.filter(Boolean).map((t) => ({ tabId: t.id, title: t.title, url: t.url }));
  }
  if (method === "navigate" && !/^https?:\/\//.test(String(p.url ?? ""))) throw new Error("Only http and https links can be opened.");
  // A tab of its own, so the page you're on stays put. Only while it may use your tabs at all.
  // Opening a page changes what's in front of the person: refused in Plan first, asked about at "Ask every step".
  if (method === "navigate") {
    const level = levelFor(p.level, await bypassOk());
    if (level === "plan") return refusal("deny", level);
    if (level === "ask" && !(await confirm(`open ${String(p.url).slice(0, 80)}`, p.newTab === true ? undefined : await sharedTab(p.tabId).catch(() => undefined)))) return { denied: true, message: "The person said no." };
  }
  if (method === "navigate" && p.newTab === true) {
    const { follow } = await chrome.storage.local.get("follow");
    if (!follow) await sharedTab();
    const tab = await chrome.tabs.create({ url: String(p.url) });
    const page = await settle(tab.id);
    await share(tab.id);
    await log("open", { tabId: tab.id, url: String(p.url) });
    return { opened: page.url, title: page.title, tabId: tab.id };
  }
  const tabId = await sharedTab(p.tabId);
  if (method === "scroll") return run(tabId, { type: "scroll", direction: p.direction });
  if (method === "read") {
    await log("read", { tabId });
    return run(tabId, { type: "read" });
  }
  if (method === "click") {
    const r = await act(tabId, { type: "click", ref: p.ref, text: p.text }, p.level);
    await log("click", { tabId, target: p.ref ?? p.text, result: r?.blocked ? "blocked" : r?.denied ? "denied" : r?.error ? "not found" : "done" });
    return r?.clicked ? { ...r, ...(await settle(tabId)) } : r;
  }
  if (method === "type") {
    const r = await act(tabId, { type: "type", ref: p.ref, text: p.text, value: String(p.value ?? ""), submit: !!p.submit }, p.level);
    await log("type", { tabId, target: p.ref ?? p.text, chars: String(p.value ?? "").length, submit: !!p.submit });
    return r;
  }
  if (method === "navigate") {
    const url = String(p.url);
    await chrome.tabs.update(tabId, { url });
    await log("navigate", { tabId, url });
    const page = await settle(tabId);
    await run(tabId, { type: "banner", on: true, working: state.working }).catch(() => {});
    return { opened: page.url, title: page.title };
  }
  throw new Error("Unknown request.");
}

// Only Stjarna's own pages may ask for anything: the same sites the bridge script runs on (see manifest.json).
const APP_SITES = chrome.runtime.getManifest().content_scripts[0].matches.map((m) => m.replace(/\/\*$/, ""));
const isAppSite = (url) => {
  try {
    const u = new URL(url);
    return APP_SITES.includes(`${u.protocol}//${u.hostname}`);
  } catch {
    return false;
  }
};

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const from = (page) => sender.id === chrome.runtime.id && sender.url?.startsWith(chrome.runtime.getURL(page));
  const job =
    msg?.from === "app" && isAppSite(sender.origin ?? sender.url)
      ? // The bridge runs in Stjarna's own tab, or in the side panel's frame (no tab, or a frame inside one in tests).
        fromApp(msg.method, msg.params, !sender.tab || sender.frameId > 0)
      : msg?.from === "page" && msg.method === "stop" && sender.tab?.id !== undefined
        ? stopByPerson("stopped on the page")
        : msg?.from === "confirm" && from("confirm.html")
          ? Promise.resolve(pending.get(msg.id)?.(msg.allow === true))
          : msg?.from === "panel" && msg.method === "follow" && from("sidepanel.html")
            ? setFollow(msg.on === true)
            : Promise.reject(new Error("Not allowed."));
  job.then((result) => reply({ ok: true, result }), (err) => reply({ ok: false, error: String(err?.message ?? err) }));
  return true;
});

chrome.commands.onCommand.addListener((c) => c === "stop-all" && stopByPerson("keyboard shortcut"));
chrome.tabs.onRemoved.addListener((id) => state.shared.delete(id) && save());
// Keep the banner on a shared tab after it loads a new page.
chrome.tabs.onUpdated.addListener(async (id, info) => {
  await ready;
  if (info.status === "complete" && state.shared.has(id)) run(id, { type: "banner", on: true, working: state.working }).catch(() => {});
});

// For tests: the service worker exposes these.
globalThis.mooncShare = share;
globalThis.mooncStop = stop;
globalThis.mooncApp = fromApp;
globalThis.mooncUpdate = useNewVersion;
globalThis.mooncLink = link;
