// Local preview: a site running on this computer (a dev server Claude Code or a terminal started, like
// http://localhost:5173) shown in a panel inside MoonlightC, instead of popping open another browser.

/** Only this computer's own addresses (never the internet). */
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d{2,5})?(\/[^\s]*)?$/i;
// Ports that aren't websites you made: the local AI models (Ollama) and MoonlightC's own helpers.
const NOT_SITES = new Set(["11434"]);

/** A local address made safe to show: 0.0.0.0 becomes localhost; anything else (or MoonlightC itself) is refused. */
export function localUrl(raw: string, own = typeof location === "undefined" ? "" : location.origin): string | undefined {
  let s = raw.trim().replace(/[.,;:)\]'"`>]+$/, "");
  if (/^\d{2,5}$/.test(s)) s = `http://localhost:${s}`;
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(s)) s = `http://${s}`;
  if (!LOCAL.test(s)) return undefined;
  let u: URL;
  try {
    u = new URL(s.replace("0.0.0.0", "localhost"));
  } catch {
    return undefined;
  }
  if (NOT_SITES.has(u.port) || u.origin === own) return undefined;
  return u.toString();
}

/** The first local site address in some text (a dev server's "Local: http://localhost:5173/" line, say). */
export function findLocalUrl(text: string, own?: string) {
  for (const m of text.matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d{2,5}[^\s"'`<>)\]]*/gi)) {
    const u = localUrl(m[0], own);
    if (u) return u;
  }
  return undefined;
}

export const PREVIEW_EVENT = "moonc:local-preview";
/** Open the preview panel at this address. */
export function showLocalPreview(url: string) {
  const u = localUrl(url);
  if (u) dispatchEvent(new CustomEvent(PREVIEW_EVENT, { detail: u }));
  return u;
}

/** Is something answering at this address yet? (Can't read the page from here; only whether it connects.) */
export async function reachable(url: string, ms = 3000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    await fetch(url, { mode: "no-cors", cache: "no-store", signal: ctl.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}
