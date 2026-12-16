import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

// File pickers styled as buttons used to hide their input entirely, so Tab skipped them.
test("the Import button in Privacy & data can be reached with the keyboard", async ({ page }) => {
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const tab = page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Privacy & data", exact: true });
  await tab.click();
  await tab.focus();
  const input = page.getByText("Import", { exact: true }).locator("input[type=file]");
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press("Tab");
    reached = await input.evaluate((el) => el === document.activeElement);
  }
  expect(reached).toBe(true);
  await expect(input).toHaveAccessibleName(/Import/);
});
