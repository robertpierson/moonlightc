// The side panel: MoonlightC's own chat in a frame, under a bar that decides whether the AI may use the tab you're on.
// The switch lives here and not in the web page, so nothing on the web can turn it on.
const $ = (id) => document.getElementById(id);

// The chat's address. Tests pass ?app= with a local server; only sites listed in the manifest are accepted.
const SITES = chrome.runtime.getManifest().content_scripts[0].matches.map((m) => m.replace(/\/\*$/, ""));
const asked = new URLSearchParams(location.search).get("app");
const allowed = asked && SITES.includes(`${new URL(asked).protocol}//${new URL(asked).hostname}`);
const origin = allowed ? new URL(asked).origin : SITES[0];

let slow;
function open() {
  $("offline").hidden = true;
  $("app").hidden = false;
  $("app").src = `${origin}/panel`;
  clearTimeout(slow);
  slow = setTimeout(() => {
    $("offline").hidden = false;
    $("app").hidden = true;
  }, 20_000);
}
$("retry").onclick = open;
open();

// The chat says which colors it uses once it's on screen (and again when the theme changes).
addEventListener("message", (e) => {
  if (e.source !== $("app").contentWindow || e.origin !== origin || e.data?.source !== "moonc-look") return;
  clearTimeout(slow);
  $("offline").hidden = true;
  $("app").hidden = false;
  for (const k of ["bg", "fg", "accent"]) if (CSS.supports("color", e.data[k])) document.documentElement.style.setProperty(`--${k}`, e.data[k]);
});

async function render() {
  const [{ follow = false, audit = [] }, { shared = {} }, [tab]] = await Promise.all([
    chrome.storage.local.get(["follow", "audit"]),
    chrome.storage.session.get("shared"),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);
  $("follow").checked = follow;
  const title = tab?.title || "this tab";
  $("status").textContent = !follow
    ? "Off. It can't see your tabs."
    : !/^https?:/.test(tab?.url ?? "")
      ? "This page can't be used. Open a website."
      : tab.id in shared
        ? `Using ${title}`
        : `Uses ${title} when you send`;
  $("log").replaceChildren(
    ...(audit.length ? audit.slice(0, 30) : [{ action: "Nothing yet." }]).map((e) => {
      const li = document.createElement("li");
      li.textContent = e.at ? `${new Date(e.at).toLocaleTimeString()} ${e.action}${e.target ? ` "${e.target}"` : ""}${e.url ? ` ${e.url}` : ""}${e.result ? ` (${e.result})` : ""}` : e.action;
      return li;
    }),
  );
}
$("follow").onchange = (e) => chrome.runtime.sendMessage({ from: "panel", method: "follow", on: e.target.checked }).then(render);
chrome.storage.onChanged.addListener(render);
chrome.tabs.onActivated.addListener(render);
chrome.tabs.onUpdated.addListener((_id, info) => (info.title || info.status) && render());
render();
