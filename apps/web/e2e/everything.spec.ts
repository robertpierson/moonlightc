import { expect, test } from "@playwright/test";

test("All chats (inside Today) lists every chat, moves and trashes several at once, and Undo brings them back", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:v1")) return;
    const chat = (id: string, title: string, workspace?: "cowork") => ({ id, title, messages: [], updatedAt: Date.now(), workspace });
    localStorage.setItem(
      "moonc:v1",
      JSON.stringify({ chats: [chat("a", "Pasta recipe"), chat("b", "Trip to Lisbon"), chat("c", "Tidy Downloads", "cowork")], projects: [{ id: "f1", name: "Cooking", instructions: "", files: [], createdAt: 0 }], connections: [], favorites: [], modes: [] }),
    );
  });
  await page.goto("/app");
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  // All chats sits inside the Today tab (Ctrl+3), one tap from your day.
  await page.keyboard.press("Control+3");
  await page.getByRole("tablist", { name: "In Today" }).getByRole("tab", { name: "All chats" }).click({ timeout: 8000 });
  await expect(page.getByRole("heading", { name: "All chats" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "All chats" })).toHaveAttribute("aria-selected", "true");
  const list = page.getByRole("list", { name: "All chats" });
  await expect(list.getByRole("button", { name: "Tidy Downloads" })).toBeVisible();

  await page.getByRole("radio", { name: "Agent tasks" }).click();
  await expect(list.getByRole("button", { name: "Pasta recipe" })).toHaveCount(0);
  await page.getByRole("radio", { name: "All", exact: true }).click();

  await page.getByLabel("Pick Pasta recipe").check();
  await page.getByLabel("Move picked to folder").selectOption("f1");
  await expect(page.getByText("Moved 1 to Cooking.")).toBeVisible();
  await expect(list.getByText("Cooking")).toBeVisible();

  await page.getByLabel("Pick Trip to Lisbon").check();
  await page.getByLabel("Pick Tidy Downloads").check();
  await page.getByRole("toolbar", { name: "Picked chats" }).getByRole("button", { name: "Trash" }).click();
  await expect(list.getByRole("button", { name: "Trip to Lisbon" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("button", { name: "Trip to Lisbon" })).toBeVisible();
  await expect(list.getByRole("button", { name: "Tidy Downloads" })).toBeVisible();
});
