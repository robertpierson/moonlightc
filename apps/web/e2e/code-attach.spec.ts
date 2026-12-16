import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("a screenshot can go to the code assistant with the message", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Shot");
  await page.getByRole("button", { name: "Create project" }).click();

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Attach a screenshot or file" }).click();
  await (await chooser).setFiles({ name: "design.png", mimeType: "image/png", buffer: PNG });
  const list = page.getByRole("list", { name: "Attachments" });
  await expect(list.getByText("design.png")).toBeVisible();

  const sent = page.waitForRequest((r) => r.url().endsWith("/api/chat") && r.method() === "POST");
  await page.getByLabel("Describe a change").fill("make it look like this");
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  expect((await sent).postData()).toContain("data:image/png;base64,");
  await expect(list).toHaveCount(0);
});
