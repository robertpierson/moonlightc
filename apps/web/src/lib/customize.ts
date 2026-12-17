import { z } from "zod";

export const VIEWS = ["chat", "code", "library", "subscriptions", "studio", "compare", "connections", "models", "terminal", "projects", "automations", "community", "friends", "mods", "customize"] as const;
export type ViewId = (typeof VIEWS)[number];

export const THEMES = [
  { id: "moonlight", name: "Moonlight", note: "Follows light or dark mode" },
  { id: "silver", name: "Silver", note: "Metallic glass" },
  { id: "graphite", name: "Graphite", note: "Neutral dark" },
  { id: "midnight", name: "Midnight", note: "Deep blue dark" },
  { id: "paper", name: "Paper", note: "Warm light" },
  { id: "contrast", name: "High contrast", note: "Maximum legibility" },
  { id: "tungsten", name: "Tungsten", note: "Cool metal dark" },
  { id: "cobalt", name: "Cobalt", note: "Deep blue, bright accent" },
  { id: "forest", name: "Forest", note: "Dark green, calm" },
  { id: "ember", name: "Ember", note: "Warm dark, orange glow" },
  { id: "plum", name: "Plum", note: "Dark violet" },
  { id: "terminal", name: "Terminal", note: "Green on black" },
  { id: "oled", name: "True black", note: "Pure black, saves battery" },
  { id: "frost", name: "Frost", note: "Icy light blue" },
  { id: "blossom", name: "Blossom", note: "Soft pink light" },
  { id: "sage", name: "Sage", note: "Quiet green light" },
  { id: "dune", name: "Dune", note: "Sand and sun" },
  { id: "lilac", name: "Lilac", note: "Gentle violet light" },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];
const DARK_THEMES: ThemeId[] = ["graphite", "midnight", "contrast", "tungsten", "cobalt", "forest", "ember", "plum", "terminal", "oled"];
export const isDarkTheme = (t: ThemeId) => DARK_THEMES.includes(t);
export const themeMode = (t: ThemeId): "dark" | "light" | undefined => (t === "moonlight" ? undefined : DARK_THEMES.includes(t) ? "dark" : "light");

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
  bigInput: z.boolean().default(false),
  // New installs start focused: Subscriptions and Community are one switch away in Appearance.
  hidden: z.array(z.enum(VIEWS)).default(["subscriptions", "community"]),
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
  defaultModeId: z.string().max(64).optional(),
  onlyLocal: z.boolean().default(false),
});
export type Distro = z.infer<typeof DistroSchema>;

export const DEFAULT_LOOK: Look = LookSchema.parse({ theme: "moonlight" });

const all: ViewId[] = [...VIEWS];
const except = (...keep: ViewId[]) => all.filter((v) => !keep.includes(v) && v !== "customize");

export const DISTROS: Distro[] = [
  { id: "moon", name: "Moon", description: "Just chat, with a big input. Nothing else in the way.", look: { ...DEFAULT_LOOK, bigInput: true, hidden: except("chat") }, onlyLocal: false },
  { id: "studio", name: "Studio", description: "For making images, video and voices.", look: { ...DEFAULT_LOOK, theme: "midnight", hidden: except("chat", "studio") }, onlyLocal: false },
  { id: "forge", name: "Forge", description: "For coding: chat, terminals, projects and connections.", look: { ...DEFAULT_LOOK, theme: "graphite", hidden: except("chat", "terminal", "projects", "connections", "models") }, defaultModeId: "coder", onlyLocal: false },
  { id: "command", name: "Command", description: "Everything on, dense layout.", look: { ...DEFAULT_LOOK, density: "compact", hidden: [] }, onlyLocal: false },
  { id: "offline", name: "Offline", description: "Local models only. Works with no internet.", look: { ...DEFAULT_LOOK, theme: "paper", hidden: except("chat", "models", "terminal") }, onlyLocal: true },
];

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
