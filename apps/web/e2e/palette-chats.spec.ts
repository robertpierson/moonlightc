import { expect, test } from "@playwright/test";

test("the command palette finds an older chat by name", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:v1")) return;
    const msg = (id: string, text: string) => ({ id, role: "user", parts: [{ type: "text", text }] });
    const chats = Array.from({ length: 60 }, (_, i) => ({ id: `c${i}`, title: `Note ${i}`, titled: true, updatedAt: 1_700_000_000_000 - i * 60_000, messages: [msg(`m${i}`, `note ${i}`)] }));
    chats[59] = { ...chats[59], title: "Garden plan", messages: [msg("m59", "where do the tomatoes go")] };
    localStorage.setItem("moonc:v1", JSON.stringify({ chats, connections: [], favorites: [], modes: [] }));
  });
  await page.goto("/app");
  // Wait until the app is running, so the shortcut has something listening for it.
  await expect(page.getByText("Note 0").first()).toBeVisible();
  const box = page.getByPlaceholder("Type a command, chat or model…");
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass();
  await box.fill("garden plan");
  await expect(page.getByRole("option", { name: "Garden plan" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByText("where do the tomatoes go")).toBeVisible();
});
