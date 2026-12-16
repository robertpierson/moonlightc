import { expect, test, type Page } from "@playwright/test";
import { openMenu } from "./helpers";

// The browser's install offer, faked: Chrome fires this when the app can be installed.
const offerInstall = (page: Page) =>
  page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    e.prompt = async () => {};
    e.userChoice = Promise.resolve({ outcome: "dismissed" });
    dispatchEvent(e);
  });

// The sidebar: the side panel on a computer, the slide-out menu on a phone.
const sidebar = (page: Page, isMobile: boolean) => (isMobile ? page.getByRole("dialog") : page.getByRole("complementary").filter({ has: page.getByRole("navigation", { name: "Chats" }) }));

test("the sidebar's Install MoonlightC can be hidden, and stays hidden", async ({ page, isMobile }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await openMenu(page);
  await offerInstall(page);
  await expect(sidebar(page, isMobile).getByRole("button", { name: "Install MoonlightC", exact: true })).toBeVisible();
  await sidebar(page, isMobile).getByRole("button", { name: "Hide Install MoonlightC" }).click();
  await expect(sidebar(page, isMobile).getByRole("button", { name: "Install MoonlightC", exact: true })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await openMenu(page);
  await offerInstall(page);
  await expect(sidebar(page, isMobile).getByRole("navigation", { name: "Chats" })).toBeVisible();
  await expect(sidebar(page, isMobile).getByRole("button", { name: "Install MoonlightC", exact: true })).toHaveCount(0);
});
