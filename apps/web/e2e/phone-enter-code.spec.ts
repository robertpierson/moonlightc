import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

// On a phone the return key adds a line in the code assistant's box (the arrow button sends), like the chat box.
test("the return key adds a line in Code on a phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones and tablets only");
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Tips");
  await page.getByRole("button", { name: "Create project" }).click();

  const box = page.getByLabel("Describe a change");
  await box.fill("a tip calculator");
  await box.press("Enter");
  await box.pressSequentially("with a dark theme");
  await expect(box).toHaveValue("a tip calculator\nwith a dark theme");
});
