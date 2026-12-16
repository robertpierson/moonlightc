import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

// The preview used to be a blank white box for several seconds while the app started, which looked broken.
test("the preview says it's starting, then shows the app", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Tips");
  await page.getByRole("button", { name: "Create project" }).click();

  await page.getByRole("tab", { name: "Preview" }).click();
  const preview = page.getByTestId("code-preview");
  await expect(preview.frameLocator("iframe").first().getByRole("heading", { name: "Hello from MoonlightC" })).toBeVisible({ timeout: 45_000 });
  await expect(preview.getByText("Starting your app…")).toHaveCount(0);
});
