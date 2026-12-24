// Runs only on MoonlightC's own pages. Passes the app's requests to the extension and the answers back.
// Other websites never get this script, so they can't reach the extension.
// In a frame it works only when that frame is this extension's own side panel.
const PANEL = chrome.runtime.getURL("").slice(0, -1);
if (window === top || (location.ancestorOrigins.length === 1 && location.ancestorOrigins[0] === PANEL)) {
  document.documentElement.dataset.mooncExtension = chrome.runtime.getManifest().version;

  window.addEventListener("message", (e) => {
    if (e.source !== window || e.data?.source !== "moonc-app" || typeof e.data.id !== "string") return;
    const { id, method, params } = e.data;
    chrome.runtime
      .sendMessage({ from: "app", method, params })
      .then((r) => window.postMessage(r?.ok ? { source: "moonc-ext", id, result: r.result } : { source: "moonc-ext", id, error: r?.error ?? "No answer." }, location.origin))
      .catch((err) => window.postMessage({ source: "moonc-ext", id, error: String(err?.message ?? err) }, location.origin));
  });
}
