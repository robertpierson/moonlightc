import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

// A tiny PNG (1x1 purple pixel).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("the same profile picture can be chosen again after removing it", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Settings");
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Profile" }).click();
  const input = page.locator('input[type="file"][accept="image/*"]');
  const file = { name: "me.png", mimeType: "image/png", buffer: PNG };
  await input.setInputFiles(file);
  // The picker is cleared after each pick, or the browser ignores choosing the same file twice.
  await expect(input).toHaveValue("");
  const remove = page.getByRole("button", { name: "Remove", exact: true });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(remove).toHaveCount(0);
  // Picking the very same file again has to work too.
  await input.setInputFiles(file);
  await expect(remove).toBeVisible();
});
