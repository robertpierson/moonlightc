import { expect, test } from "@playwright/test";

// A link like /app?open=studio opens that section, so sections can be shared and bookmarked.
test("a link with ?open= opens that section and tidies the address", async ({ page }) => {
  await page.goto("/app?open=studio");
  await expect(page).toHaveTitle("Studio · MoonlightC");
  await expect(page).toHaveURL(/\/app$/);

  await page.goto("/app?open=settings");
  await expect(page).toHaveTitle("Settings · MoonlightC");
  await expect(page.getByRole("navigation", { name: "Settings" })).toBeVisible();
});

test("an unknown section in the link just opens the chat", async ({ page }) => {
  await page.goto("/app?open=nowhere");
  await expect(page).toHaveTitle("Chat · MoonlightC");
});
