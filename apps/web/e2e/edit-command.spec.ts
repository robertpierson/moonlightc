import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("your own command can be changed without deleting it", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Settings");
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Commands", exact: true }).click();
  await page.getByLabel("Name").fill("shout");
  await page.getByLabel("What it sends").fill("Say this loudly: {input}");
  await page.getByRole("button", { name: "Add command" }).click();
  await expect(page.getByText("/shout", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Edit /shout" }).click();
  await expect(page.getByLabel("What it sends")).toHaveValue("Say this loudly: {input}");
  await page.getByLabel("What it sends").fill("Shout this: {input}");
  // Keeping the same name is fine while changing it.
  await expect(page.getByText(/You already have/)).toHaveCount(0);
  await page.getByRole("button", { name: "Save command" }).click();

  await expect(page.getByText("Shout this: {input}")).toBeVisible();
  await expect(page.getByText("Say this loudly: {input}")).toHaveCount(0);
  await expect(page.getByText("/shout", { exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Add command" })).toBeVisible();
});
