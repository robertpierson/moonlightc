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

// When an answer fails, you pick another model and it answers the same message, so nothing is typed twice.
test("a failed answer offers another model and retries there", async ({ page }, info) => {
  // Each run needs its own words: the mock fails a given message only the first time.
  const ask = `flaky ${info.project.name} question`;
  await connectMock(page);
  await page.getByLabel("Message", { exact: true }).fill(ask);
  await page.getByRole("button", { name: "Send message" }).click();
  const alert = page.getByRole("alert").filter({ has: page.getByRole("button", { name: "Retry" }) });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Choose another model" }).click();
  await page.getByRole("option", { name: /mock-other/ }).click();
  await expect(page.getByText(`Echo from mock-other: ${ask}`)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/mock-other/);
});
