import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test("on a wide screen each settings button sits beside its text, not under it", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones stack the button under the text on purpose.");
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await openMenu(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Privacy & data", exact: true }).click();
  for (const [label, button] of [
    ["Export your data", "Export"],
    ["Import chats from ChatGPT or Claude", "Import"],
    ["Empty all Trash", "Empty all Trash"],
    ["Delete everything on this device", "Delete all data"],
  ]) {
    // The label comes before the button in the page, so first() is the label even where both say the same thing.
    const text = page.getByText(label, { exact: true }).first().locator("xpath=..");
    const row = text.locator("xpath=..");
    const control = row.locator(":scope > :last-child");
    await expect(control, label).toContainText(button);
    const t = await text.boundingBox();
    const b = await control.boundingBox();
    expect(t && b, label).toBeTruthy();
    // The button starts above the bottom of the text block and to its right.
    expect(b!.y, label).toBeLessThan(t!.y + t!.height);
    expect(b!.x, label).toBeGreaterThanOrEqual(t!.x + t!.width - 1);
  }
});
