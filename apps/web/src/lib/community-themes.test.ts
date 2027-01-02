import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COMMUNITY_THEMES, cssTheme, LookSchema } from "./customize";

const css = readFileSync(join(__dirname, "../app/themes.css"), "utf8");
const tokens = (name: string) => {
  const m = css.match(new RegExp(`:root\\[data-theme="${name}"\\][^{]*\\{([^}]*)\\}`));
  if (!m) throw new Error(`no CSS for ${name}`);
  return Object.fromEntries([...m[1].matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]));
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe("community themes", () => {
  it("has the ten popular ones, each with a dark and a light side", () => {
    expect(COMMUNITY_THEMES.map((t) => t.name)).toEqual(["Catppuccin", "Tokyo Night", "Dracula", "Nord", "Gruvbox", "Rosé Pine", "One", "Everforest", "GitHub", "Solarized"]);
    for (const t of COMMUNITY_THEMES) {
      expect(cssTheme(t.id, true)).toBe(`${t.id}-dark`);
      expect(cssTheme(t.id, false)).toBe(`${t.id}-light`);
      expect(LookSchema.shape.theme.safeParse(t.id).success).toBe(true);
    }
  });

  it("keeps every text color readable on its background (WCAG AA, 4.5 to 1)", () => {
    const low: string[] = [];
    for (const t of COMMUNITY_THEMES)
      for (const side of ["dark", "light"]) {
        const v = tokens(`${t.id}-${side}`);
        const pairs: [string, string][] = [
          ["foreground", "background"],
          ["foreground", "card"],
          ["foreground", "popover"],
          ["foreground", "accent"],
          ["muted-foreground", "background"],
          ["muted-foreground", "muted"],
          ["muted-foreground", "card"],
          ["primary-foreground", "primary"],
          ["foreground", "sidebar"],
        ];
        for (const [fg, bg] of pairs) {
          const c = contrast(v[fg], v[bg]);
          if (c < 4.5) low.push(`${t.id}-${side} ${fg} on ${bg}: ${c.toFixed(2)}`);
        }
      }
    expect(low).toEqual([]);
  });
});
