import { expect, test } from "@playwright/test";

test("an empty chat is just the greeting and the message box: no suggestions, no bar on top", async ({ page, isMobile }) => {
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Plan my week" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "More to try" })).toHaveCount(0);
  if (!isMobile && page.viewportSize()!.width >= 768) await expect(page.locator(".app-bar:visible")).toHaveCount(0);
  await page.goto("/app?open=cowork");
  await expect(page.getByRole("heading", { name: "What are we getting done?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pick the best option" })).toHaveCount(0);
});

test("the + menu: files, commands and tools", async ({ page }) => {
  await page.goto("/app");
  const plus = page.getByRole("button", { name: "Add files and more" });
  await plus.click();
  const files = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Add photos and files" }).click();
  await files;
  await plus.click();
  await page.getByRole("menuitem", { name: "Commands" }).click();
  await expect(page.getByRole("listbox", { name: "Commands" })).toBeVisible();
  await expect(page.getByLabel("Message", { exact: true })).toBeFocused();
});
