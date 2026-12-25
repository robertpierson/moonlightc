import { expect, test } from "@playwright/test";

test("Settings says which MoonlightC this is", async ({ page, isMobile }) => {
  test.skip(isMobile, "the version sits under the Settings list on wider screens");
  await page.goto("/app");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByTestId("app-version")).toHaveText("MoonlightC on the web");
});
