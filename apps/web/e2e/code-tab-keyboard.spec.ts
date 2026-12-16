import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

// Opening the Code tab puts you in "Search files" with a keyboard, but on a phone that popped up
// the on-screen keyboard over the code you came to read.
test("the Code tab doesn't pop up a phone's keyboard", async ({ page, isMobile }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Tips");
  await page.getByRole("button", { name: "Create project" }).click();

  await page.getByRole("tab", { name: "Code" }).click();
  const search = page.getByLabel("Search files");
  await expect(search).toBeVisible();
  if (isMobile) await expect(search).not.toBeFocused();
  else await expect(search).toBeFocused();
});
