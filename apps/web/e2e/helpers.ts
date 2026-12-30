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
const SETTINGS: Record<string, string> = { Connections: "Connectors", Customize: "Appearance", Mods: "Plugins & mods", "Local models": "Local models", Memory: "General", Usage: "Models & usage", Commands: "Commands" };

/** Keep whatever was changed in Settings (the Save / Reset bar blocks leaving otherwise). */
export async function saveSettings(page: Page) {
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  if (await bar.isVisible()) {
    await bar.getByRole("button", { name: "Save changes" }).click();
    await expect(bar).toHaveCount(0);
  }
}

// These left the side menu: they open from the command palette (and from the chat sidebar / composer).
const PALETTE: Record<string, string> = { Code: "Code", Projects: "Folders", Compare: "Compare", Subscriptions: "Subscriptions", Hub: "Everything" };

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
    await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: SETTINGS[name], exact: true }).click();
    // Memory opens from its row in General; Usage by day is folded inside Models & usage.
    if (name === "Memory") await page.getByRole("button", { name: "See what it remembers" }).click();
    if (name === "Usage") await page.getByText("Usage by day and by model").click();
    return;
  }
  await page.getByRole("button", { name, exact: true }).click();
}
