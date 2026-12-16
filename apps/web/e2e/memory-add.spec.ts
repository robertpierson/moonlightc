import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("adding a memory uses a box on the page, and deleting one can be undone", async ({ page }) => {
  let popups = 0;
  page.on("dialog", (d) => (popups++, d.dismiss()));
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Memory");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("New memory").fill("I'm vegetarian");
  await page.getByLabel("New memory").press("Enter");
  const list = page.getByRole("list", { name: "Memories" });
  await expect(list).toContainText("I'm vegetarian");
  expect(popups).toBe(0);

  await list.getByRole("button", { name: "Delete memory" }).click();
  await expect(page.getByRole("list", { name: "Memories" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list).toContainText("I'm vegetarian");
});
