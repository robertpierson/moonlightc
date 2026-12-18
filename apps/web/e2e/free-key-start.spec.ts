import { expect, test } from "@playwright/test";

// A browser that can't run the built-in AI gets three short steps to a free Google key on the first screen.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "gpu", { configurable: true, get: () => ({ requestAdapter: async () => null }) });
  });
  // Stand in for Google's model list (CI can't reach Google).
  await page.route("**/api/models", (r) =>
    r.fulfill({ contentType: "application/json", body: JSON.stringify({ models: [{ id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" }] }) }),
  );
});

test("pasting a free Google key connects it, picks Free, and sends the question that was waiting", async ({ page }) => {
  await page.route("**/api/chat", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Stopped by the test." }) }));
  await page.goto("/app?q=Hello%20there");
  const start = page.getByRole("region", { name: "Get a free AI" });
  await expect(start.getByRole("link", { name: "Open Google AI Studio" })).toHaveAttribute("href", "https://aistudio.google.com/app/apikey");

  // An empty box says what to do, next to the form.
  await start.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(start.getByRole("alert")).toHaveText("Paste the key from Google in the box first.");

  const sent = page.waitForRequest("**/api/chat");
  await start.getByLabel("Google key").fill("AIzaSyTestKey000000000000000000000000000");
  await start.getByRole("button", { name: "Connect", exact: true }).click();
  expect((await sent).postData()).toContain("Hello there");
  await expect(page.getByText("Google connected. You're chatting free.")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/Free/);
});

test("other companies are still one tap away", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("region", { name: "Get a free AI" }).getByRole("button", { name: "Connect a model" }).click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});
