import { expect, test } from "@playwright/test";
import { settingsPage, nav, openMenu, saveSettings } from "./helpers";

const go = nav;

test("distros restyle the app and change which sections show", async ({ page }) => {
  await page.goto("/app");
  await go(page, "Customize");
  await page.getByRole("button", { name: /^Sindri/ }).click();
  // The app is light by default, so the setup shows its light side.
  await expect(page.locator("html")).toHaveAttribute("data-theme", "hearth-light");
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

  // Rökkr is a dark one, so picking it turns dark on.
  await page.getByRole("button", { name: /^Rökkr/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  // The window itself never scrolls (it used to slide up when a setup was picked).
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: /^Mani\b/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", /^moonstone/);
  await go(page, "Chat");
  await expect(page.getByLabel("Message", { exact: true })).toHaveClass(/text-\[1\.0625rem\]/);
  await openMenu(page);
  await expect(page.getByRole("button", { name: "Studio", exact: true }).locator("visible=true")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Settings", exact: true }).locator("visible=true")).toHaveCount(1);
});

test("themes show in the big preview before you pick one", async ({ page }) => {
  // Someone who already chose dark: the app keeps it.
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:light-look")) return;
    localStorage.setItem("moonc:light-look", "1");
    localStorage.setItem("theme", "dark");
  });
  await page.goto("/app");
  await go(page, "Customize");
  await page.getByRole("radio", { name: /^Ember/ }).focus();
  await expect(page.getByText("Ember, preview only")).toBeVisible();
  await expect(page.locator("figure [data-preview-theme=ember]")).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);

  // Every theme is a family with a light and a dark side; the Color mode picks the side.
  await page.getByRole("radiogroup", { name: "Color mode" }).getByRole("radio", { name: "Dark" }).click();
  await expect(page.getByRole("radio", { name: /^Frost/ })).toHaveCount(0);
  await page.getByRole("radio", { name: /^Ember/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "ember");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByText("Ember, your theme now")).toBeVisible();
});

test("theme picker, editor and reset", async ({ page }) => {
  await page.goto("/app");
  await go(page, "Customize");
  // Ink is a family: true black in dark mode, Paper by day.
  await page.getByRole("radiogroup", { name: "Color mode" }).getByRole("radio", { name: "Light" }).click();
  await page.getByRole("radio", { name: /^Ink/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "paper");
  await page.getByRole("radio", { name: /^Full control/ }).click();
  await page.getByLabel("primary color", { exact: true }).fill("#ff0000");
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"))).toBe("#ff0000");
  await saveSettings(page);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "paper");
  await go(page, "Customize");
  await page.getByRole("button", { name: "Reset everything to default" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
});

test("a shared distro link asks before applying", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "clipboard permission");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/app");
  await go(page, "Customize");
  await page.getByRole("radio", { name: /^Full control/ }).click();
  await page.getByRole("radio", { name: /Midnight/ }).click();
  await page.getByLabel("Save your current setup").fill("Night Owl");
  await page.getByRole("button", { name: "Copy share link" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain("/app?distro=");

  await page.getByRole("button", { name: "Reset everything to default" }).click();
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(page.getByRole("dialog", { name: "Apply shared distro" })).toContainText("Night Owl");
  // In the light look, the Midnight family shows its light side, Frost.
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "frost");
  await page.getByRole("button", { name: "Apply Night Owl" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "frost");
});

test("shortcuts can be rebound", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard");
  await page.goto("/app");
  await go(page, "Customize");
  await page.getByRole("radio", { name: /^Full control/ }).click();
  await page.getByRole("button", { name: "Change shortcut for Command palette" }).click();
  await page.keyboard.press("Control+Shift+L");
  await expect(page.getByRole("button", { name: "Change shortcut for Command palette" })).toHaveText(/Ctrl\+Shift\+L/);
  await page.keyboard.press("Control+Shift+L");
  await expect(page.getByPlaceholder("Type a command, chat or model…")).toBeVisible();
});

test("profile name and picture, and saving your own theme", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Settings");
  await settingsPage(page, "Account", "Profile");
  await page.getByLabel("Your name").fill("Shawn Moon");
  // A 1x1 PNG is enough to exercise the picture path.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png });
  await expect(page.locator('img[src^="data:image/jpeg"]').first()).toBeAttached();
  await go(page, "Chat");
  await expect(page.getByRole("heading", { name: "What can I help with, Shawn?" })).toBeVisible();
  await openMenu(page);
  await expect(page.getByText("Shawn Moon").locator("visible=true")).toHaveCount(1);
  await page.keyboard.press("Escape");

  await go(page, "Customize");
  await page.getByRole("radiogroup", { name: "Color mode" }).getByRole("radio", { name: "Light" }).click();
  await page.getByRole("radio", { name: /^Ink/ }).click();
  await page.getByRole("radio", { name: /^Full control/ }).click();
  await page.getByLabel("primary color", { exact: true }).fill("#123456");
  await page.getByLabel("Theme name").fill("Night ink");
  await page.getByRole("button", { name: "Save as my theme" }).click();
  await page.getByRole("radio", { name: /Pale sun/ }).first().click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  await page.getByRole("radiogroup", { name: "My themes" }).getByRole("radio", { name: "Night ink" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "paper");
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"))).toBe("#123456");
});

test("Settings changes wait for Save; Cancel puts them back; leaving with unsaved changes is blocked", async ({ page }) => {
  await page.goto("/app");
  await go(page, "Settings");
  await settingsPage(page, "Account", "Profile");
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await expect(bar).toHaveCount(0);
  await page.getByLabel("Your name").fill("Draft name");
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Your name")).toHaveValue("");
  await expect(bar).toHaveCount(0);

  await page.getByLabel("Your name").fill("Saved name");
  await openMenu(page);
  await page.getByRole("group", { name: "Mode" }).locator("visible=true").getByRole("button", { name: "Chat" }).click();
  if ((page.viewportSize()?.width ?? 1280) < 768) await page.keyboard.press("Escape");
  await expect(bar).toContainText("Save or cancel your changes before you leave");
  await expect(page.getByRole("navigation", { name: "Settings" })).toBeVisible();
  await bar.getByRole("button", { name: "Save changes" }).click();
  await expect(bar).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "What can I help with, Saved?" })).toBeVisible();
});

test("appearance levels: Simple shows a few choices, Full control shows fonts, text size and message style, all previewed live", async ({ page }) => {
  await page.goto("/app");
  await go(page, "Customize");
  await expect(page.getByRole("radio", { name: /^Simple/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("heading", { name: "Background" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Type and messages" })).toHaveCount(0);

  await page.getByRole("radio", { name: /^More/ }).click();
  await expect(page.getByRole("heading", { name: "Background" })).toBeVisible();
  await page.getByRole("radiogroup", { name: "Accent color" }).getByRole("radio").first().click();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"))).toBe("#3d4a63");
  // Range inputs can't be typed into; set the value the way a drag would.
  await page.getByLabel(/Text size/).evaluate((el: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, "1.2");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).toBe("calc(var(--base-font) * 1.2)");

  await page.getByRole("radio", { name: /^Full control/ }).click();
  await page.getByRole("radiogroup", { name: "Font" }).getByRole("radio", { name: /Serif/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-font", "serif");
  await page.getByRole("switch", { name: /plain text/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-messages", "plain");
  await page.getByRole("radiogroup", { name: "Chat width" }).getByRole("radio", { name: "Wide" }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--chat-width"))).toBe("68rem");

  // Nothing sticks until Save: Cancel in the bar puts the old look back.
  await page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-font", "default");
  await expect.poll(() => page.evaluate(() => document.documentElement.style.fontSize)).toBe("");
  // The level you picked is a view preference, so it stays.
  await expect(page.getByRole("radio", { name: /^Full control/ })).toHaveAttribute("aria-checked", "true");
});

test("ready-made modes: add one in a click and it joins your modes", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Settings");
  await settingsPage(page, "Memory", "Modes");
  await page.getByRole("button", { name: "Add Interview coach" }).click();
  await expect(page.getByRole("button", { name: "Interview coach added" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Edit Interview coach" })).toBeVisible();
  await saveSettings(page);
  await page.reload();
  await nav(page, "Settings");
  await settingsPage(page, "Memory", "Modes");
  await expect(page.getByRole("button", { name: "Edit Interview coach" })).toBeVisible();
});

test("trying a ready-made setup in Settings says it still needs Save", async ({ page }) => {
  await page.goto("/app");
  await go(page, "Customize");
  await page.getByRole("button", { name: /^Bifrost.*For making/ }).click();
  // Unsaved: the bar asks for Save, and no "applied" toast claims it's done.
  await expect(page.getByRole("region", { name: "Unsaved changes" })).toBeVisible();
  await expect(page.getByText("Bifrost applied.")).toHaveCount(0);
  await page.getByRole("region", { name: "Unsaved changes" }).getByRole("button", { name: "Cancel" }).click();
});
