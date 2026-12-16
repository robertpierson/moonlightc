import { expect, test } from "@playwright/test";

test("an empty key gets a plain message instead of the browser's bubble", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByRole("alert")).toContainText("key in the box above first");
});

test("a missing page says so in its title", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page).toHaveTitle("Page not found · MoonlightC");
});
