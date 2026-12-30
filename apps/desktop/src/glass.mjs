// The gel look of a Clear window: Windows blurs whatever is behind it (live wallpapers too) and adds no color.
// Electron's own backgroundMaterial always brings a grey or white haze, so this asks Windows directly.
import { createRequire } from "node:module";
import { screen } from "electron";
import { pixelAt } from "./computer.mjs";

/** The blurs Windows offers. It has no setting for anything in between. */
const STATES = { off: 0, light: 3, strong: 4 };
/** @returns {level is keyof typeof STATES} */
export const isBlur = (level) => Object.hasOwn(STATES, level);
const gels = new WeakMap();

let api;
function load() {
  if (api) return api;
  const koffi = createRequire(import.meta.url)("koffi");
  const Policy = koffi.struct("ACCENT_POLICY", { state: "int", flags: "int", color: "uint32", animation: "int" });
  koffi.struct("COMPOSITION_DATA", { attribute: "int", data: "ACCENT_POLICY *", size: "size_t" });
  const set = koffi.load("user32.dll").func("int __stdcall SetWindowCompositionAttribute(intptr_t hwnd, COMPOSITION_DATA *data)");
  const dwm = koffi.load("dwmapi.dll").func("int __stdcall DwmSetWindowAttribute(intptr_t hwnd, uint32 attribute, int *value, uint32 size)");
  return (api = {
    // The color is black at 1 of 255, because fully clear switches the blur off.
    blur: (hwnd, level) => set(hwnd, { attribute: 19, data: { state: STATES[level], flags: 0, color: level === "off" ? 0 : 0x01000000, animation: 0 }, size: koffi.sizeof(Policy) }),
    round: (hwnd) => dwm(hwnd, 33, [2], 4),
  });
}

/** Blurs what's behind `win`. A PC that can't blur paints solid black instead, so there it goes back to plain see-through. */
export function gel(win, log, level = "strong") {
  const hwnd = win.getNativeWindowHandle().readBigInt64LE();
  /** False when this PC turned out not to blur. */
  const check = () =>
    new Promise((done) =>
      setTimeout(() => {
        if (level === "off" || win.isDestroyed() || !win.isVisible() || win.isMinimized()) return done(true);
        const { x, y, width } = win.getBounds();
        // The very top edge has nothing drawn on it (the title sits lower).
        const spots = [0.3, 0.45, 0.6].map((part) => screen.dipToScreenPoint({ x: Math.round(x + width * part), y: y + 3 }));
        if (!spots.every((p) => pixelAt(p.x, p.y) === "000000")) return done(true);
        load().blur(hwnd, (level = "off"));
        log("clear window: this PC can't blur, showing plain see-through");
        done(false);
      }, 600),
    );
  const set = (next) => {
    try {
      load().blur(hwnd, (level = next));
      return check();
    } catch (e) {
      log(`clear window: no blur (${e.message})`);
      return Promise.resolve(false);
    }
  };
  try {
    load().round(hwnd);
  } catch {
    // Square corners then. The blur below reports what went wrong.
  }
  gels.set(win, { set, level: () => level });
  set(level);
  win.on("show", check);
  win.on("focus", check);
}

/** Changes how strong the blur is, right away. False when this PC can't blur. */
export const setGel = (win, level) => gels.get(win)?.set(level) ?? Promise.resolve(true);
/** The blur on `win` right now. */
export const gelOf = (win) => gels.get(win)?.level();
