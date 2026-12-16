import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("a connector address typed without https:// gets it", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Connections");
  await page.getByRole("button", { name: "Add a connector" }).click();
  const url = page.getByLabel("Server URL");
  await url.fill("example.com/mcp");
  await url.press("Tab");
  await expect(url).toHaveValue("https://example.com/mcp");
  await url.fill("http://127.0.0.1:4020/mcp");
  await url.press("Tab");
  await expect(url).toHaveValue("http://127.0.0.1:4020/mcp");
});
