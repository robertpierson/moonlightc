import { expect, test, type Page } from "@playwright/test";
import { nav } from "./helpers";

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

// Compare asks two models the same question side by side, and the answer you keep becomes a normal chat.
test("compare two models and continue with the better answer", async ({ page }) => {
  await connectMock(page);
  await nav(page, "Compare");
  await expect(page.getByRole("heading", { name: "Ask several models" })).toBeVisible();

  // An empty box offers a few questions; one tap fills it in.
  const ideas = page.getByRole("group", { name: "Question ideas" });
  await ideas.getByRole("button", { name: "Explain black holes to a 10-year-old" }).click();
  await expect(page.getByLabel("Question to compare")).toHaveValue("Explain black holes to a 10-year-old");
  await expect(ideas).toHaveCount(0);

  await page.getByLabel("Question to compare").fill("which is faster");
  await page.getByRole("button", { name: "Ask both" }).click();
  const first = page.getByRole("region", { name: "Answer 1" });
  const second = page.getByRole("region", { name: "Answer 2" });
  await expect(first.getByText("Echo from mock-fast: which is faster")).toBeVisible();
  await expect(second.getByText("Echo from mock-other: which is faster")).toBeVisible();
  await expect(second.getByText(/done in \d/)).toBeVisible();

  // A third column, then remove it again.
  await page.getByRole("button", { name: "Add a model" }).click();
  await expect(page.getByRole("button", { name: "Ask all three" })).toBeVisible();
  await page.getByRole("button", { name: "Remove model 3" }).click();
  await expect(page.getByRole("button", { name: "Ask both" })).toBeVisible();

  await second.getByRole("button", { name: "Keep this one" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  await expect(page.getByText("Echo from mock-other: which is faster")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/mock-other/);

  // From any question in a chat, Compare opens with that question filled in.
  const question = page.locator('[data-role="user"]').last();
  await question.hover();
  await question.getByRole("button", { name: "Compare answers from other models" }).click();
  await expect(page.getByLabel("Question to compare")).toHaveValue("which is faster");
});

test("compare without a model offers a free Google key, which unlocks Compare", async ({ page }) => {
  // Stand in for Google's model list (CI can't reach Google).
  await page.route("**/api/models", (r) =>
    r.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ models: [{ id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" }, { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro" }] }),
    }),
  );
  await page.goto("/app?open=compare");
  const start = page.getByRole("region", { name: "Get a free AI" });
  await expect(start.getByRole("link", { name: "Open Google AI Studio" })).toBeVisible();
  await expect(start.getByRole("button", { name: "Connect a model" })).toBeVisible();
  await start.getByLabel("Google key").fill("AIzaSyTestKey000000000000000000000000000");
  await start.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByText("Google connected. Pick two models and ask.")).toBeVisible();
  await expect(page.getByLabel("Question to compare")).toBeVisible();
});
