import { expect, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

/** On phones the sections live in a slide-out menu. Wait for any previous menu to finish closing, open it, confirm. */
export async function openMenu(page: Page) {
  if (!isPhone(page)) return;
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

// These live inside Settings now.
const SETTINGS: Record<string, [tab: string, page: string]> = {
  Connections: ["Add-ons", "Connectors"],
  Customize: ["Appearance", "Appearance"],
  Mods: ["Add-ons", "Plugins & mods"],
  "Local models": ["Models", "Local models"],
  Memory: ["Memory", "Memory"],
  Usage: ["Models", "Models & usage"],
  Commands: ["Memory", "Commands"],
};

/** Opens a page in Settings: its tab on the left, then the page (a tab with only one page is named after it). */
export async function settingsPage(page: Page, tab: string, name: string) {
  const button = page.getByRole("navigation", { name: "Settings", exact: true }).getByRole("button", { name: new RegExp(`^(${tab}|${name})$`) });
  await button.click();
  await expect(button).toHaveAttribute("aria-current", "page");
  const pages = page.getByRole("navigation", { name: `${tab} pages` });
  if (await pages.count()) await pages.getByRole("button", { name, exact: true }).click();
}

/** Keep whatever was changed in Settings (the Save / Reset bar blocks leaving otherwise). */
export async function saveSettings(page: Page) {
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  if (await bar.isVisible()) {
    await bar.getByRole("button", { name: "Save changes" }).click();
    await expect(bar).toHaveCount(0);
  }
}

// These left the side menu: they open from the command palette (and from the chat sidebar / composer).
const PALETTE: Record<string, string> = { Code: "Code", Projects: "Folders", Compare: "Compare", Subscriptions: "Subscriptions", Hub: "Orbit" };

export async function nav(page: Page, name: string) {
  if (!SETTINGS[name] && name !== "Settings") await saveSettings(page);
  if (PALETTE[name]) {
    // Phones have no Ctrl+K: the palette opens from "Search everything" at the foot of the menu.
    if (isPhone(page)) {
      await openMenu(page);
      await page.getByRole("button", { name: "Search everything" }).click();
    } else {
      // The shortcut only works once the app has loaded, so press again until the palette shows.
      const box = page.getByPlaceholder("Type a command, chat or model…");
      await expect(async () => {
        if (!(await box.isVisible())) await page.keyboard.press("Control+k");
        await expect(box).toBeVisible({ timeout: 1500 });
      }).toPass({ timeout: 15_000 });
    }
    await page.getByPlaceholder("Type a command, chat or model…").fill(PALETTE[name]);
    await page.getByRole("option", { name: PALETTE[name], exact: true }).first().click();
    return;
  }
  await openMenu(page);
  if (SETTINGS[name]) {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await settingsPage(page, ...SETTINGS[name]);
    // Usage by day is folded inside Models & usage.
    if (name === "Usage") await page.getByText("Usage by day and by model").click();
    return;
  }
  await page.getByRole("button", { name, exact: true }).click();
}

/** A stand-in for the PC app around the page. Add the parts a test looks at to window.moonc in a second init script. */
export const fakePc = (page: Page) =>
  page.addInitScript(() => {
    // Listeners never fire and questions get no answer.
    const quiet = (known: object = {}) =>
      new Proxy(known, { get: (t, k) => (k in t ? t[k as keyof typeof t] : String(k).startsWith("on") ? () => () => {} : async () => undefined) });
    Object.assign(window, {
      moonc: {
        platform: "win32",
        version: "9.9.9",
        hardware: async () => ({ ramGB: 16, cores: 8, gpus: [] }),
        ...Object.fromEntries(["engine", "projects", "mini", "clipboard"].map((k) => [k, quiet()])),
        claude: quiet({ status: async () => ({ installed: false }) }),
        computer: quiet({ status: async () => ({ active: false }) }),
        remote: quiet({ state: async () => [], grants: async () => [], audit: async () => [] }),
        device: { info: async () => ({ id: "d1", name: "testpc" }) },
        secrets: { get: async () => null, set: async () => {} },
        settings: quiet({ get: async () => ({ openAtLogin: false, keepRunning: false }) }),
        keys: { scan: async () => [] },
        files: { grants: async () => [], audit: async () => [] },
        notify: async () => {},
        onDeepLink: () => () => {},
        ollama: { status: async () => ({ installed: false, running: false, models: [] }) },
        terminals: quiet({ tools: async () => [] }),
      },
    });
  });
