import { expect, test, type Page } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

async function send(page: Page, text: string) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
}

test("code edits to an artifact are still there after closing and reopening it", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('[role="dialog"][data-state="open"]')).toHaveCount(0);

  await send(page, "```html\n<title>Card</title><p>hi</p>\n```");
  await page.getByRole("button", { name: "Open Card" }).click();
  const panel = page.getByRole("region", { name: "Artifact" });
  await panel.getByRole("tab", { name: "Code" }).click();
  await panel.getByLabel("Artifact code").fill("<title>Card</title><p>my edit</p>");
  await panel.getByRole("button", { name: "Close artifact" }).click();
  await expect(panel).toHaveCount(0);

  await page.getByRole("button", { name: "Open Card" }).click();
  await panel.getByRole("tab", { name: "Code" }).click();
  await expect(panel.getByLabel("Artifact code")).toHaveValue("<title>Card</title><p>my edit</p>");

  await panel.getByRole("button", { name: "Undo my code edits" }).click();
  await expect(panel.getByLabel("Artifact code")).toHaveValue(/<p>hi<\/p>/);
  await expect(panel.getByRole("button", { name: "Undo my code edits" })).toHaveCount(0);
});
