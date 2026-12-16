import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("a Code chat deleted for good from Trash can be undone for a moment", async ({ page, isMobile }) => {
  test.skip(isMobile, "uses the desktop sidebar");
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:v1")) return;
    const chat = { id: "k1", title: "Fix the header", updatedAt: Date.now(), messages: [] };
    localStorage.setItem("moonc:v1", JSON.stringify({ chats: [], codeTrash: [{ projectId: "p-gone", projectName: "Site", chat, trashedAt: Date.now() }], connections: [], favorites: [], modes: [] }));
  });
  await page.goto("/app");
  await nav(page, "Code");
  await page.getByText("Trash (1)").locator("visible=true").click();
  const trash = page.getByRole("list", { name: "Code Trash" }).locator("visible=true");
  await trash.getByRole("button", { name: "Delete Fix the header for good" }).click();
  await expect(page.getByText("Trash (1)").locator("visible=true")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Trash (1)").locator("visible=true")).toBeVisible();
});
