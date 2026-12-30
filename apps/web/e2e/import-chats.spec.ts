import { expect, test } from "@playwright/test";
import { fakePc, openMenu } from "./helpers";

test("imports chats from a Claude export, once (no duplicates)", async ({ page }) => {
  await page.goto("/app");
  const file = {
    name: "conversations.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([{ uuid: "44444444-4444-4444-8444-444444444444", name: "Trip to Kyoto", updated_at: "2026-10-01T10:00:00Z", chat_messages: [{ sender: "human", text: "Plan 3 days in Kyoto" }, { sender: "assistant", text: "Day 1: Fushimi Inari..." }] }])),
  };
  await openMenu(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Privacy & data", exact: true }).click();
  const input = page.getByText("Import", { exact: true }).locator("input[type=file]");
  await input.setInputFiles(file);
  await expect(page.getByText("Imported 1 chat from Claude.")).toBeVisible();
  await input.setInputFiles(file);
  await expect(page.getByText("Those Claude chats are already here.")).toBeVisible();
  await page.goto("/app");
  await openMenu(page);
  await expect(page.getByText("Trip to Kyoto").locator("visible=true").first()).toBeVisible();
});

test("the PC app offers an export you downloaded, once", async ({ page }) => {
  await fakePc(page);
  await page.addInitScript(() => {
    const chats = [{ uuid: "55555555-5555-4555-8555-555555555555", name: "Bread for beginners", updated_at: "2026-10-01T10:00:00Z", chat_messages: [{ sender: "human", text: "How long to proof?" }] }];
    Object.assign((window as unknown as { moonc: object }).moonc, {
      exports: { find: async () => [{ id: "e1", name: "conversations.json" }], read: async () => new TextEncoder().encode(JSON.stringify(chats)) },
    });
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Bring them in" }).click();
  await expect(page.getByText("Imported 1 chat from Claude.")).toBeVisible();
  await openMenu(page);
  await expect(page.getByText("Bread for beginners").locator("visible=true").first()).toBeVisible();
  await page.reload();
  await openMenu(page);
  await expect(page.getByText("Bread for beginners").locator("visible=true").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bring them in" })).toHaveCount(0);
});
