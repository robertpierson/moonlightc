import { expect, test, type Page } from "@playwright/test";
import { openMenu } from "./helpers";

const file = {
  name: "conversations.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify([{ uuid: "77777777-7777-4777-8777-777777777777", name: "Garden plan", updated_at: "2026-10-01T10:00:00Z", chat_messages: [{ sender: "human", text: "hi" }, { sender: "assistant", text: "hello" }] }])),
};

async function openPrivacy(page: Page) {
  await openMenu(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Privacy & data", exact: true }).click();
}

test("Empty all Trash is off with nothing in Trash; importing twice says the chats are already here", async ({ page }) => {
  test.skip(test.info().project.name === "mobile", "settings side menu is the desktop layout");
  await page.goto("/app");
  await openPrivacy(page);
  await expect(page.getByRole("button", { name: "Empty all Trash" })).toBeDisabled();
  await expect(page.getByText("The Chat, Cowork and Code Trash are empty.")).toBeVisible();

  const input = page.getByText("Import", { exact: true }).locator("input[type=file]");
  await input.setInputFiles(file);
  await expect(page.getByText("Imported 1 chat")).toBeVisible();
  await input.setInputFiles(file);
  await expect(page.getByText("Those Claude chats are already here.")).toBeVisible();
});
