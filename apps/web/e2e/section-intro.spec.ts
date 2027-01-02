import { expect, test } from "@playwright/test";

// A new person sees what each tab is for once, closes it, and can bring it back from Settings.
test("each tab says what it's for the first time, once", async ({ page }) => {
  await page.goto("/app");
  const chat = page.getByRole("region", { name: "About Chat" });
  await expect(chat).toContainText("Talk with any AI you connect");
  await chat.getByRole("button", { name: "Got it" }).click();
  await expect(chat).toHaveCount(0);

  const modes = page.getByRole("group", { name: "Mode" }).locator("visible=true");
  await expect(modes.getByRole("button", { name: "Cloud" })).toHaveAttribute("title", /Hand off a whole job/);
  await modes.getByRole("button", { name: "Cloud" }).click();
  const cloud = page.getByRole("region", { name: "About Cloud" });
  await expect(cloud).toContainText("Chat to talk it through, Cloud to hand off a job, Orbit to keep track of it all.");
  await cloud.getByRole("button", { name: "Close the note about Cloud" }).click();

  await modes.getByRole("button", { name: "Orbit" }).click();
  await expect(page.getByRole("region", { name: "About Orbit" })).toContainText("Your assistant that remembers");

  // Closed stays closed.
  await page.reload();
  await page.getByRole("group", { name: "Mode" }).locator("visible=true").getByRole("button", { name: "Chat" }).click();
  await expect(page.getByRole("region", { name: "About Chat" })).toHaveCount(0);
});
