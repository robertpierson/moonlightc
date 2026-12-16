import { expect, test, type Page } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

async function send(page: Page, text: string) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
}

test("a branch of a project chat stays in the project", async ({ page }) => {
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
  await page.getByLabel("Instructions for every chat in this project").fill("Answer in French.");
  await page.getByRole("button", { name: "Save project" }).click();
  await page.getByRole("button", { name: "New chat in this project" }).click();
  await send(page, "hello");
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("Answer in French.");

  const answer = page.locator('[data-role="assistant"]').last();
  await answer.hover();
  await answer.getByRole("button", { name: "Branch into a new chat from here" }).click();
  await send(page, "and in the branch?");
  // The project's instructions still reach the model in the branch.
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("and in the branch?");
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("Answer in French.");

  await nav(page, "Chat");
  await nav(page, "Projects");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByRole("region", { name: "Chats in this project" })).toContainText("(branch)");
});
