import { expect, test, type Page } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

async function send(page: Page, text: string) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
}

test("moving a chat to a project says so, can be undone, and marks where it is", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "uses the desktop sidebar");
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await nav(page, "Projects");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Bakery");
  await page.getByRole("button", { name: "Save project" }).click();
  await nav(page, "Chat");
  await send(page, "hello");
  await expect(page.getByText("Echo from mock-fast: hello")).toBeVisible();

  const options = page.getByRole("button", { name: /^Options for / }).first();
  await options.click();
  await page.getByRole("menuitem", { name: "Move to project" }).click();
  await page.getByRole("menuitem", { name: "Bakery" }).click();
  await expect(page.getByText("Moved to Bakery.")).toBeVisible();

  await options.click();
  await page.getByRole("menuitem", { name: "Move to project" }).click();
  await expect(page.getByRole("menuitem", { name: "Bakery" })).toHaveAttribute("data-disabled", "");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Undo" }).click();
  await options.click();
  await page.getByRole("menuitem", { name: "Move to project" }).click();
  await expect(page.getByRole("menuitem", { name: "Bakery" })).not.toHaveAttribute("data-disabled", "");
  await expect(page.getByRole("menuitem", { name: "No project" })).toHaveCount(0);
});
