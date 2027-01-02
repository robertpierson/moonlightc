import { z } from "zod";

export const VIEWS = ["chat", "code", "library", "subscriptions", "studio", "connections", "models", "terminal", "projects", "automations", "community", "friends", "mods", "customize"] as const;
export type ViewId = (typeof VIEWS)[number];

export const THEMES = [
  { id: "moonlight", name: "Pale sun", note: "Fjord blue and pale sun" },
  { id: "dusk", name: "Twilight", note: "Soft pastel dusk" },
  { id: "moonstone", name: "Moonstone", note: "Silver blue" },
  { id: "aurora", name: "Aurora", note: "Northern lights" },
  { id: "hearth", name: "Hearth", note: "Warm glow of a fire" },
  { id: "pine", name: "Pine", note: "Quiet northern forest" },
  { id: "raven", name: "Raven", note: "Feather gray and lavender" },
  { id: "silver", name: "Silver", note: "Metallic glass" },
  { id: "graphite", name: "Graphite", note: "Neutral gray" },
  { id: "midnight", name: "Midnight", note: "Deep blue" },
  { id: "paper", name: "Paper", note: "Warm light" },
  { id: "contrast", name: "High contrast", note: "Maximum legibility" },
  { id: "tungsten", name: "Tungsten", note: "Cool metal" },
  { id: "cobalt", name: "Cobalt", note: "Blue with a bright accent" },
  { id: "forest", name: "Forest", note: "Calm green" },
  { id: "ember", name: "Ember", note: "Warm orange" },
  { id: "plum", name: "Plum", note: "Violet" },
  { id: "terminal", name: "Terminal", note: "Green, like a console" },
  { id: "oled", name: "Ink", note: "True black, or warm paper by day" },
  { id: "frost", name: "Frost", note: "Icy light blue" },
  { id: "blossom", name: "Blossom", note: "Soft rose" },
  { id: "sage", name: "Sage", note: "Quiet green light" },
  { id: "dune", name: "Dune", note: "Sand and sun" },
  { id: "lilac", name: "Lilac", note: "Gentle violet light" },
  // Popular community themes, each with its own dark and light side (issue #190).
  { id: "catppuccin", name: "Catppuccin", note: "Mocha and Latte pastels", community: true },
  { id: "tokyonight", name: "Tokyo Night", note: "Night and Day blues", community: true },
  { id: "dracula", name: "Dracula", note: "Dracula and Alucard", community: true },
  { id: "nord", name: "Nord", note: "Polar night and snow storm", community: true },
  { id: "gruvbox", name: "Gruvbox", note: "Warm retro colors", community: true },
  { id: "rosepine", name: "Rosé Pine", note: "Main and Dawn", community: true },
  { id: "onedark", name: "One", note: "One Dark and One Light", community: true },
  { id: "everforest", name: "Everforest", note: "Soft greens and earth", community: true },
  { id: "github", name: "GitHub", note: "GitHub's light and dark", community: true },
  { id: "solarized", name: "Solarized", note: "Balanced light and dark", community: true },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];

// Every theme has a dark and a light side and follows your light/dark mode. The light-only themes from before
// became the light side of a family, so old saved choices still work.
const PAIRS: Partial<Record<ThemeId, [dark: string, light: string]>> = {
  dusk: ["dusk", "dusk-light"],
  moonstone: ["moonstone", "moonstone-light"],
  aurora: ["aurora", "aurora-light"],
  hearth: ["hearth", "hearth-light"],
  pine: ["pine", "pine-light"],
  raven: ["raven", "raven-light"],
  graphite: ["graphite", "silver"],
  midnight: ["midnight", "frost"],
  cobalt: ["cobalt", "frost"],
  tungsten: ["tungsten", "silver"],
  forest: ["forest", "sage"],
  ember: ["ember", "dune"],
  plum: ["plum", "lilac"],
  oled: ["oled", "paper"],
  terminal: ["terminal", "terminal-light"],
  contrast: ["contrast", "contrast-light"],
  blossom: ["blossom-dark", "blossom"],
  catppuccin: ["catppuccin-dark", "catppuccin-light"],
  tokyonight: ["tokyonight-dark", "tokyonight-light"],
  dracula: ["dracula-dark", "dracula-light"],
  nord: ["nord-dark", "nord-light"],
  gruvbox: ["gruvbox-dark", "gruvbox-light"],
  rosepine: ["rosepine-dark", "rosepine-light"],
  onedark: ["onedark-dark", "onedark-light"],
  everforest: ["everforest-dark", "everforest-light"],
  github: ["github-dark", "github-light"],
  solarized: ["solarized-dark", "solarized-light"],
};
const FAMILY_OF: Partial<Record<ThemeId, ThemeId>> = { silver: "graphite", frost: "midnight", sage: "forest", dune: "ember", lilac: "plum", paper: "oled" };
export const themeFamily = (t: ThemeId): ThemeId => FAMILY_OF[t] ?? t;
/** The themes shown as cards: one per family. Stjarna's own first, then the popular community ones. */
export const THEME_FAMILIES = THEMES.filter((t) => !(t.id in FAMILY_OF) && !("community" in t));
export const COMMUNITY_THEMES = THEMES.filter((t) => "community" in t);
/** The CSS theme to use for a theme in light or dark mode (undefined = Pale sun, from globals.css). */
export function cssTheme(t: ThemeId, dark: boolean): string | undefined {
  const f = themeFamily(t);
  if (f === "moonlight") return undefined;
  return PAIRS[f]?.[dark ? 0 : 1] ?? f;
}

/** Tokens the theme editor can change. */
export const EDITABLE = ["background", "foreground", "card", "primary", "primary-foreground", "accent", "border", "sidebar"] as const;

const shortcut = z.string().regex(/^(mod\+)?(shift\+)?(alt\+)?[a-z0-9/.,;]$/).max(20);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const wallpaper = z
  .string()
  .max(2_000_000)
  .regex(/^(https:\/\/[^\s"'()]+|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/);

export const LookSchema = z.object({
  theme: z.enum(THEMES.map((t) => t.id) as [ThemeId, ...ThemeId[]]),
  overrides: z.partialRecord(z.enum(EDITABLE), color).default({}),
  radius: z.number().min(0).max(1.5).optional(),
  wallpaper: wallpaper.optional(),
  wallpaperTint: z.number().min(0).max(0.95).default(0.6),
  /** How much the Clear window dims what's behind it (PC app). */
  clearShade: z.number().min(0).max(0.8).optional(),
  // Background picture/video look and effects (Customize > Background).
  backdrop: z
    .object({
      blur: z.number().min(0).max(30).default(0),
      hue: z.number().min(-180).max(180).default(0),
      saturate: z.number().min(0).max(2).default(1),
      brightness: z.number().min(0.3).max(1.5).default(1),
      effect: z.enum(["none", "rain", "snow", "lanterns", "fireflies", "stars"]).default("none"),
      amount: z.number().min(0.2).max(2).default(1),
    })
    .default({ blur: 0, hue: 0, saturate: 1, brightness: 1, effect: "none", amount: 1 }),
  density: z.enum(["comfortable", "compact"]).default("comfortable"),
  /** The star on the start screen turns slowly. */
  starStill: z.boolean().optional(),
  bigInput: z.boolean().default(false),
  // New installs start focused: Subscriptions and Community are one switch away in Appearance.
  hidden: z.array(z.enum(VIEWS)).default(["subscriptions", "automations", "friends"]),
  sidebarSide: z.enum(["left", "right"]).default("left"),
  shortcuts: z.object({ palette: shortcut, newChat: shortcut }).default({ palette: "mod+k", newChat: "mod+shift+o" }),
  // Full control: type, size, how messages look, and how much moves.
  font: z.enum(["default", "rounded", "serif", "mono"]).default("default"),
  textScale: z.number().min(0.85).max(1.3).default(1),
  messages: z.enum(["bubbles", "plain"]).default("bubbles"),
  motion: z.enum(["full", "calm"]).default("full"),
  chatWidth: z.enum(["normal", "wide", "full"]).default("normal"),
});

export const FONTS = [
  { id: "default", name: "Clean", note: "Geist, the default" },
  { id: "rounded", name: "Rounded", note: "Soft and friendly" },
  { id: "serif", name: "Serif", note: "Like a book" },
  { id: "mono", name: "Mono", note: "Like code" },
] as const;

/** Accent colors for one-click picking (the primary token). */
export const ACCENTS = ["#3d4a63", "#2f5fb3", "#1f7a6d", "#7a4fb3", "#b34f6a", "#b3742f", "#4b5563"] as const;

/** How much of Appearance to show: a few big choices, more, or every setting. */
export const LEVELS = [
  { id: "simple", name: "Simple", note: "Pick a ready-made look" },
  { id: "more", name: "More", note: "Colors, background and layout" },
  { id: "full", name: "Full control", note: "Every color, font, size and shortcut" },
] as const;
export type Level = (typeof LEVELS)[number]["id"];
export type Look = z.infer<typeof LookSchema>;

export const DistroSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().min(1).max(40),
  description: z.string().max(200).default(""),
  look: LookSchema,
  /** A setup made for the dark (or the light) switches to it. */
  mode: z.enum(["dark", "light"]).optional(),
  defaultModeId: z.string().max(64).optional(),
  onlyLocal: z.boolean().default(false),
});
export type Distro = z.infer<typeof DistroSchema>;

export const DEFAULT_LOOK: Look = LookSchema.parse({ theme: "moonlight" });

const all: ViewId[] = [...VIEWS];
const except = (...keep: ViewId[]) => all.filter((v) => !keep.includes(v) && v !== "customize");

// Named after Old Norse, where the ids are older. Each keeps its job and wears one of the soft themes.
export const DISTROS: Distro[] = [
  { id: "rokkr", name: "Rökkr", description: "Twilight. Soft pastel dark that is easy on the eyes, with the usual sections.", look: { ...DEFAULT_LOOK, theme: "dusk" }, mode: "dark", onlyLocal: false },
  { id: "moon", name: "Mani", description: "The moon. Just chat, with a big input. Nothing else in the way.", look: { ...DEFAULT_LOOK, theme: "moonstone", bigInput: true, hidden: except("chat") }, onlyLocal: false },
  { id: "balanced", name: "Sol", description: "The sun, and the default: chat, models, studio and community, without the extras.", look: { ...DEFAULT_LOOK }, onlyLocal: false },
  { id: "studio", name: "Bifrost", description: "The rainbow bridge. For making images, video and voices.", look: { ...DEFAULT_LOOK, theme: "aurora", hidden: except("chat", "studio") }, onlyLocal: false },
  { id: "forge", name: "Sindri", description: "The master smith. For coding: chat, terminals, projects and connections.", look: { ...DEFAULT_LOOK, theme: "hearth", hidden: except("chat", "terminal", "projects", "connections", "models") }, defaultModeId: "coder", onlyLocal: false },
  { id: "offline", name: "Vidar", description: "The silent god. Only models on this PC show in the model menu, so nothing you type leaves it.", look: { ...DEFAULT_LOOK, theme: "pine", hidden: except("chat", "models", "terminal") }, onlyLocal: true },
  { id: "command", name: "Odin", description: "The one who sees everything. Every section on, in a dense layout.", look: { ...DEFAULT_LOOK, theme: "raven", density: "compact", hidden: [] }, onlyLocal: false },
];

/** How much each ready-made setup shows, simplest first (shown on its card). */
export const DISTRO_LEVEL: Record<string, [number, string]> = { rokkr: [2, "Basic"], moon: [1, "Simplest"], balanced: [2, "Balanced"], studio: [2, "Focused"], forge: [3, "Focused"], offline: [2, "Focused"], command: [4, "Everything"] };

/** Shareable link payload (base64url JSON). Everything is validated before it's offered to the user. */
export function encodeDistro(d: Distro) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeDistro(s: string): Distro {
  const json = decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
  return DistroSchema.parse(JSON.parse(json));
}

/** "mod" = Ctrl on Windows/Linux, Cmd on Mac. */
export function matchShortcut(e: KeyboardEvent, spec: string) {
  const parts = spec.split("+");
  const key = parts[parts.length - 1];
  return (
    e.key.toLowerCase() === key &&
    parts.includes("mod") === (e.ctrlKey || e.metaKey) &&
    parts.includes("shift") === e.shiftKey &&
    parts.includes("alt") === e.altKey
  );
}

export function shortcutFromEvent(e: KeyboardEvent): string | undefined {
  if (["control", "meta", "shift", "alt"].includes(e.key.toLowerCase()) || e.key.length !== 1) return undefined;
  return [(e.ctrlKey || e.metaKey) && "mod", e.shiftKey && "shift", e.altKey && "alt", e.key.toLowerCase()].filter(Boolean).join("+");
}

export const prettyShortcut = (s: string, mac: boolean) => s.replace("mod", mac ? "⌘" : "Ctrl").replace("shift", "Shift").replace("alt", mac ? "⌥" : "Alt").replace(/\+(.)$/, (_, k: string) => `+${k.toUpperCase()}`);
