import { expect, test } from "@playwright/test";

test("the first Tab offers a jump straight to the message box", async ({ page }) => {
  await page.goto("/app");
  const box = page.getByRole("combobox", { name: "Message" });
  await expect(box).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to message box" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(box).toBeFocused();
});
