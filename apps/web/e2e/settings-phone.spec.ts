import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

// On a phone the Settings sections are one scrolling row; the open one must be on screen.
test("the open Settings section is scrolled into view, and Models and keys has one name", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Settings");
  const tabs = page.getByRole("navigation", { name: "Settings" });
  const models = tabs.getByRole("button", { name: "Models and keys", exact: true });
  await models.click();
  await expect(models).toHaveAttribute("aria-current", "page");
  await expect(models).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Models and keys" }).first()).toBeVisible();
});
