import { pageAgent } from "./page.js";

// Which tabs the person shared, and when each was last used. Sharing ends after 15 idle minutes.
const IDLE_MS = 15 * 60 * 1000;
const state = { shared: new Map() }; // tabId -> lastUsed

async function load() {
  const { shared = {} } = await chrome.storage.session.get("shared");
  state.shared = new Map(Object.entries(shared).map(([k, v]) => [Number(k), v]));
}
const save = () => chrome.storage.session.set({ shared: Object.fromEntries(state.shared) });
const ready = load();

// Clicking the toolbar icon opens the chat beside the page.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

async function log(action, detail = {}) {
  const { audit = [] } = await chrome.storage.local.get("audit");
  audit.unshift({ at: new Date().toISOString(), action, ...detail });
  await chrome.storage.local.set({ audit: audit.slice(0, 200) });
}

// Asks in a small extension window (web pages can't cover or click it). No answer in 2 minutes means no.
const pending = new Map();
async function confirm(what, tabId) {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const id = crypto.randomUUID();
  const site = tab?.url ? new URL(tab.url).hostname : "this tab";
  const answer = new Promise((resolve) => pending.set(id, resolve));
  const win = await chrome.windows.create({ url: chrome.runtime.getURL(`confirm.html?${new URLSearchParams({ id, what, site })}`), type: "popup", width: 440, height: 260, focused: true });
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

/** Runs an action; if the page says it's risky, asks the person and repeats it only when they allow it. */
async function act(tabId, cmd) {
  const r = await run(tabId, cmd);
  if (!r?.needsConfirm) return r;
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
  await log("share", { tabId });
}

export async function stop(tabId, reason = "stopped") {
  await ready;
  const ids = tabId === undefined ? [...state.shared.keys()] : [tabId];
  for (const id of ids) {
    state.shared.delete(id);
    await chrome.action.setBadgeText({ tabId: id, text: "" }).catch(() => {});
    await run(id, { type: "banner", on: false }).catch(() => {});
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

/** The website the person is looking at, if it's one the AI may use (not Chrome's own pages, not MoonlightC itself). */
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
  if (id === undefined || !state.shared.has(id)) throw new Error("No tab is shared. Ask the person to open the page, click the MoonlightC icon in the toolbar and turn on \"Use the tab I'm on\".");
  state.shared.set(id, Date.now());
  await save();
  return id;
}

async function fromApp(method, p = {}, inPanel = false) {
  if (method === "ping") return { ok: true };
  // A message was just sent in the side panel. The tab in front becomes the one to work in, and stays it for the whole
  // answer, so switching tabs meanwhile never sends a click to the wrong page.
  if (method === "begin") {
    if (!inPanel) throw new Error("Only the side panel can do that.");
    const { follow } = await chrome.storage.local.get("follow");
    const tab = follow ? await frontTab() : undefined;
    if (tab) await share(tab.id);
    return { shared: !!tab };
  }
  if (method === "tabs") {
    await sharedTab().catch(() => {});
    const tabs = await Promise.all([...state.shared.keys()].map((id) => chrome.tabs.get(id).catch(() => null)));
    return tabs.filter(Boolean).map((t) => ({ tabId: t.id, title: t.title, url: t.url }));
  }
  const tabId = await sharedTab(p.tabId);
  if (method === "read") {
    await log("read", { tabId });
    return run(tabId, { type: "read" });
  }
  if (method === "click") {
    const r = await act(tabId, { type: "click", ref: p.ref, text: p.text });
    await log("click", { tabId, target: p.ref ?? p.text, result: r?.denied ? "denied" : r?.error ? "not found" : "done" });
    return r;
  }
  if (method === "type") {
    const r = await act(tabId, { type: "type", ref: p.ref, text: p.text, value: String(p.value ?? ""), submit: !!p.submit });
    await log("type", { tabId, target: p.ref ?? p.text, chars: String(p.value ?? "").length, submit: !!p.submit });
    return r;
  }
  if (method === "navigate") {
    const url = String(p.url ?? "");
    if (!/^https?:\/\//.test(url)) throw new Error("Only http and https links can be opened.");
    await chrome.tabs.update(tabId, { url });
    await log("navigate", { tabId, url });
    await new Promise((r) => setTimeout(r, 1500));
    await run(tabId, { type: "banner", on: true }).catch(() => {});
    return { opened: url };
  }
  throw new Error("Unknown request.");
}

// Only MoonlightC's own pages may ask for anything: the same sites the bridge script runs on (see manifest.json).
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
      ? // The bridge runs in MoonlightC's own tab, or in the side panel's frame (no tab, or a frame inside one in tests).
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
  if (info.status === "complete" && state.shared.has(id)) run(id, { type: "banner", on: true }).catch(() => {});
});

// For tests: the service worker exposes these.
globalThis.mooncShare = share;
globalThis.mooncStop = stop;
