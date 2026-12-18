import { expect, test, type Page } from "@playwright/test";

// Uses the local mock provider (e2e/mock-openai.mjs), so it only runs against a local server.
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

let pageErrors: string[] = [];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
});
test.afterEach(() => expect(pageErrors).toEqual([]));

async function connectMock(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
}

// One tap reshapes the last answer: shorter, simpler, deeper, a checklist or a table.
test("rework the last answer with one tap", async ({ page }) => {
  await connectMock(page);
  await page.getByLabel("Message", { exact: true }).fill("explain tides");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Echo from mock-fast: explain tides")).toBeVisible();

  const answer = page.locator('[data-role="assistant"]').last();
  await answer.hover();
  await answer.getByRole("button", { name: "Rework this answer" }).click();
  for (const label of ["Shorter", "Simpler words", "More detail", "As a checklist", "As a table"]) {
    await expect(page.getByRole("menuitem", { name: label })).toBeVisible();
  }
  await page.getByRole("menuitem", { name: "Shorter" }).click();

  await expect(page.locator('[data-role="user"]').last()).toContainText("Make that answer shorter.");
  await expect(page.getByText("Echo from mock-fast: Make that answer shorter. Keep only what matters most.")).toBeVisible();

  // Only the newest answer offers it, so older answers stay uncluttered.
  const older = page.locator('[data-role="assistant"]').first();
  await older.hover();
  await expect(older.getByRole("button", { name: "Rework this answer" })).toHaveCount(0);
});
