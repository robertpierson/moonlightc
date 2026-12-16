import { expect, test } from "@playwright/test";

test("Trash asks before emptying, and a chat deleted for good can be undone for a moment", async ({ page, isMobile }) => {
  test.skip(isMobile, "uses the desktop sidebar");
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:v1")) return;
    const chat = (id: string, title: string) => ({ id, title, titled: true, updatedAt: Date.now(), trashedAt: Date.now(), messages: [{ id: `m-${id}`, role: "user", parts: [{ type: "text", text: title }] }] });
    localStorage.setItem("moonc:v1", JSON.stringify({ chats: [], trash: [chat("t1", "Old recipe"), chat("t2", "Tax notes")], connections: [], favorites: [], modes: [] }));
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Trash (2)" }).click();
  const trash = page.getByRole("region", { name: "Trash" });

  await trash.getByRole("button", { name: "Delete Tax notes for good" }).click();
  await expect(trash.getByText("Tax notes")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(trash.getByText("Tax notes")).toBeVisible();

  page.once("dialog", (d) => d.dismiss());
  await trash.getByRole("button", { name: "Empty Trash" }).click();
  await expect(trash.getByText("Old recipe")).toBeVisible();

  page.once("dialog", (d) => (expect(d.message()).toContain("all 2 chats"), d.accept()));
  await trash.getByRole("button", { name: "Empty Trash" }).click();
  await expect(trash).toHaveCount(0);
});
