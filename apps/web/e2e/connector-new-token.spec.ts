import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock servers");

test("a connector's token can be replaced without removing it", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Connections");
  await page.getByRole("button", { name: "Add a connector" }).click();
  await page.getByLabel("Name").fill("Calc");
  await page.getByLabel("Server URL").fill("http://127.0.0.1:4020/mcp");
  await page.getByLabel("Access token (optional)").fill("test-token");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("Calc connected with 1 tool.")).toBeVisible();

  const card = page.getByRole("list", { name: "Your connectors" }).getByRole("listitem").filter({ hasText: "Calc" }).first();
  await card.getByText("Access token", { exact: true }).click();
  const box = card.getByLabel("New access token for Calc");

  // A token the server refuses is not saved.
  await box.fill("wrong");
  await card.getByRole("button", { name: "Save token" }).click();
  await expect(page.getByText(/didn't accept that token, so the old one is kept/)).toBeVisible();
  await page.getByRole("button", { name: "Check Calc" }).click();
  await expect(page.getByText("Calc works: 1 tool ready.")).toBeVisible();

  await box.fill("test-token");
  await card.getByRole("button", { name: "Save token" }).click();
  await expect(page.getByText("New token saved. Calc works: 1 tool ready.")).toBeVisible();
  await expect(box).toHaveValue("");
});
