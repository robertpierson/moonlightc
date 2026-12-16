import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

const offerInstall = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    e.prompt = async () => {};
    e.userChoice = Promise.resolve({ outcome: "dismissed" });
    dispatchEvent(e);
  });

test("the sidebar's Install MoonlightC can be hidden, and stays hidden", async ({ page }) => {
  await page.goto("/app");
  await openMenu(page);
  await offerInstall(page);
  await expect(page.getByRole("button", { name: "Install MoonlightC" })).toBeVisible();
  await page.getByRole("button", { name: "Hide Install MoonlightC" }).click();
  await expect(page.getByRole("button", { name: "Install MoonlightC" })).toHaveCount(0);

  await page.reload();
  await openMenu(page);
  await offerInstall(page);
  await expect(page.getByRole("navigation", { name: "Chats" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Install MoonlightC" })).toHaveCount(0);
});
