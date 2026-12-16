import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test("a problem note stays up long enough to read and can be closed", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:v1")) return;
    localStorage.setItem(
      "moonc:v1",
      JSON.stringify({ connections: [{ id: "f1", providerId: "fal", apiKey: "fal-test", label: "fal (images, video, audio)", models: [], addedAt: 0 }], chats: [], favorites: [], modes: [] }),
    );
  });
  await page.route("**/api/studio/models", (r) => r.fulfill({ json: { models: [{ id: "fal-ai/test-image", name: "Test image model" }] } }));
  await page.route("**/api/studio/generate", (r) => r.fulfill({ status: 400, json: { error: "The model is busy right now." } }));
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("button", { name: "Studio" }).click();
  await expect(page.getByRole("combobox", { name: "Studio model" })).toHaveText(/Test image model/);
  await page.getByLabel("Describe what you want").fill("a moon over the sea");
  await page.getByRole("button", { name: "Generate" }).click();
  const note = page.locator("[data-sonner-toast]").filter({ hasText: "The model is busy right now." });
  await expect(note).toBeVisible();
  // Other notes leave after 4 seconds; this one is still there after 6.
  await page.mouse.move(0, 0);
  await page.waitForTimeout(6000);
  await expect(note).toBeVisible();
  await note.getByRole("button", { name: "Close toast" }).click();
  await expect(note).toHaveCount(0);
});
