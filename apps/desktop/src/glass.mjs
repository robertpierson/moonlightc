// The gel look of a Clear window: Windows blurs whatever is behind it (live wallpapers too) and adds no color.
// Electron's own backgroundMaterial always brings a grey or white haze, so this asks Windows directly.
import { createRequire } from "node:module";
import { screen } from "electron";
import { pixelAt } from "./computer.mjs";

let api;
function load() {
  if (api) return api;
  const koffi = createRequire(import.meta.url)("koffi");
  const Policy = koffi.struct("ACCENT_POLICY", { state: "int", flags: "int", color: "uint32", animation: "int" });
  koffi.struct("COMPOSITION_DATA", { attribute: "int", data: "ACCENT_POLICY *", size: "size_t" });
  const set = koffi.load("user32.dll").func("int __stdcall SetWindowCompositionAttribute(intptr_t hwnd, COMPOSITION_DATA *data)");
  const dwm = koffi.load("dwmapi.dll").func("int __stdcall DwmSetWindowAttribute(intptr_t hwnd, uint32 attribute, int *value, uint32 size)");
  return (api = {
    // 4 = blur; the color is black at 1 of 255, because fully clear switches the blur off.
    blur: (hwnd, on) => set(hwnd, { attribute: 19, data: { state: on ? 4 : 0, flags: 0, color: on ? 0x01000000 : 0, animation: 0 }, size: koffi.sizeof(Policy) }),
    round: (hwnd) => dwm(hwnd, 33, [2], 4),
  });
}

/** Blurs what's behind `win`. A PC that can't blur paints solid black instead, so there it goes back to plain see-through. */
export function gel(win, log) {
  const hwnd = win.getNativeWindowHandle().readBigInt64LE();
  try {
    load().round(hwnd);
    load().blur(hwnd, true);
  } catch (e) {
    return log(`clear window: no blur (${e.message})`);
  }
  let off = false;
  const check = () =>
    setTimeout(() => {
      if (off || win.isDestroyed() || !win.isVisible() || win.isMinimized()) return;
      const { x, y, width } = win.getBounds();
      // The strip at the top has nothing drawn on it.
      const spots = [0.3, 0.45, 0.6].map((part) => screen.dipToScreenPoint({ x: Math.round(x + width * part), y: y + 14 }));
      if (!spots.every((p) => pixelAt(p.x, p.y) === "000000")) return;
      off = true;
      load().blur(hwnd, false);
      log("clear window: this PC can't blur, showing plain see-through");
    }, 600);
  check();
  win.on("show", check);
  win.on("focus", check);
}
