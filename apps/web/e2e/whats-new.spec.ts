import { expect, test } from "@playwright/test";

// What's new left Settings (it isn't linked from the app any more); the public page lists the same changes.
test("the What's new page lists recent changes", async ({ page }) => {
  await page.goto("/news");
  await expect(page.getByRole("heading", { name: "What's new", level: 1 })).toBeVisible();
  await expect(page.getByText("Locked chats: hide chats behind a PIN", { exact: false })).toBeVisible();
});
