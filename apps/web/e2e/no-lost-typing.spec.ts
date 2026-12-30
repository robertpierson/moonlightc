import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("a mode being written isn't thrown away by a stray click or Escape", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Add files and more" }).click();
  await page.getByRole("menuitem", { name: "Your modes" }).click();
  await page.getByRole("menuitem", { name: "Make a mode…" }).click();
  const dialog = page.getByRole("dialog", { name: "Modes" });
  await dialog.getByRole("button", { name: "New mode" }).click();
  await dialog.getByLabel("Instructions (system prompt)").fill("Answer like a ship's captain.");

  // Saying no keeps the dialog and the text.
  page.once("dialog", (d) => d.dismiss());
  await page.keyboard.press("Escape");
  await expect(dialog.getByLabel("Instructions (system prompt)")).toHaveValue("Answer like a ship's captain.");

  // Saying yes closes it.
  page.once("dialog", (d) => d.accept());
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // With nothing typed, it closes without asking.
  await page.getByRole("button", { name: "Add files and more" }).click();
  await page.getByRole("menuitem", { name: "Your modes" }).click();
  await page.getByRole("menuitem", { name: "Make a mode…" }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
