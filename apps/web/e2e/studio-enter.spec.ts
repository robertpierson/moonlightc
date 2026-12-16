import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("Enter in the studio prompt makes the picture on a computer; Shift+Enter adds a line", async ({ page, isMobile }) => {
  test.skip(isMobile, "on a phone the keyboard's return key adds a line, like chat");
  let calls = 0;
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:v1")) return;
    localStorage.setItem(
      "moonc:v1",
      JSON.stringify({ connections: [{ id: "f1", providerId: "fal", apiKey: "fal-test", label: "fal (images, video, audio)", models: [], addedAt: 0 }], chats: [], favorites: [], modes: [] }),
    );
  });
  await page.route("**/api/studio/models", (r) => r.fulfill({ json: { models: [{ id: "fal-ai/test-image", name: "Test image model" }] } }));
  await page.route("**/api/studio/generate", (r) => (calls++, r.fulfill({ json: { mediaType: "image/png", base64: PNG } })));
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("button", { name: "Studio" }).click();
  await expect(page.getByRole("combobox", { name: "Studio model" })).toHaveText(/Test image model/);

  const box = page.getByLabel("Describe what you want");
  await box.press("Enter");
  expect(calls).toBe(0);
  await box.fill("a moon");
  await box.press("Shift+Enter");
  await box.pressSequentially("over the sea");
  await expect(box).toHaveValue("a moon\nover the sea");
  await box.press("Enter");
  await expect(page.getByText("Saved to your gallery.")).toBeVisible();
  expect(calls).toBe(1);
});
