import { expect, test } from "@playwright/test";
import { nav, openMenu } from "./helpers";

test("Studio keeps what you were writing, and the media type, when you leave and come back", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:v1")) return;
    localStorage.setItem(
      "moonc:v1",
      JSON.stringify({ connections: [{ id: "f1", providerId: "fal", apiKey: "fal-test", label: "fal (images, video, audio)", models: [], addedAt: 0 }], chats: [], favorites: [], modes: [] }),
    );
  });
  await page.route("**/api/studio/models", (r) => r.fulfill({ json: { models: [{ id: "fal-ai/test", name: "Test model" }] } }));
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("button", { name: "Studio" }).click();
  await page.getByRole("tab", { name: "Video" }).click();
  await page.getByLabel("Describe what you want").fill("a slow pan over a misty lake");

  await nav(page, "Chat");
  await openMenu(page);
  await page.getByRole("button", { name: "Studio" }).click();
  await expect(page.getByLabel("Describe what you want")).toHaveValue("a slow pan over a misty lake");
  await expect(page.getByRole("tab", { name: "Video" })).toHaveAttribute("aria-selected", "true");

  await page.reload();
  await openMenu(page);
  await page.getByRole("button", { name: "Studio" }).click();
  await expect(page.getByLabel("Describe what you want")).toHaveValue("a slow pan over a misty lake");
});
