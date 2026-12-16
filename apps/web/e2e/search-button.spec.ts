import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test("the search button opens the command palette without the keyboard", async ({ page, isMobile }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await openMenu(page);
  const button = page.getByRole("button", { name: "Search everything" });
  if (!isMobile) await expect(button).toHaveAttribute("title", "Search chats, sections and models (Ctrl+K)");
  await button.click();
  await expect(page.getByPlaceholder("Type a command, chat or model…")).toBeVisible();
});
