import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test("Esc cancels renaming a chat, and clears the chat search", async ({ page }) => {
  test.skip(test.info().project.name === "mobile", "the sidebar chat menu is covered on desktop");
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Privacy & data", exact: true }).click();
  await page.getByText("Import", { exact: true }).locator("input[type=file]").setInputFiles({
    name: "conversations.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([{ uuid: "66666666-6666-4666-8666-666666666666", name: "Trip ideas", updated_at: "2026-10-01T10:00:00Z", chat_messages: [{ sender: "human", text: "hi" }, { sender: "assistant", text: "hello" }] }])),
  });
  await expect(page.getByText("Imported 1 chat")).toBeVisible();
  await page.goto("/app");

  const nav = page.getByRole("navigation", { name: "Chats" });
  await nav.getByRole("button", { name: "Options for Trip ideas" }).click({ force: true });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const name = nav.getByLabel("Chat name");
  await name.fill("Something else");
  await name.press("Escape");
  await expect(name).toHaveCount(0);
  await expect(nav.getByText("Trip ideas")).toBeVisible();
  await expect(nav.getByText("Something else")).toHaveCount(0);

  const search = nav.getByLabel("Search sessions");
  await search.fill("nothing like this");
  await expect(nav.getByText("No sessions match.")).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(nav.getByText("Trip ideas")).toBeVisible();
});
