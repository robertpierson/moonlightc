import { expect, test, type Page } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");
test.use({ permissions: ["clipboard-read", "clipboard-write"] });

async function send(page: Page, text: string) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
}

test("an artifact's code can be copied, and Esc closes the panel", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard test");
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await send(page, "```html\n<title>Card</title><p>hi</p>\n```");
  await page.getByRole("button", { name: "Open Card" }).click();
  const panel = page.getByRole("region", { name: "Artifact" });
  await panel.getByRole("button", { name: "Copy code" }).click();
  await expect(panel.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("<title>Card</title>");

  await page.getByRole("tab", { name: "Code" }).click();
  await page.getByLabel("Artifact code").press("Escape");
  await expect(panel).toHaveCount(0);
});
