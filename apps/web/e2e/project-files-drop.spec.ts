import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("files dropped on a project's file section are added", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "drag and drop is a desktop gesture");
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('[role="dialog"][data-state="open"]')).toHaveCount(0);

  await nav(page, "Projects");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Bakery");
  const section = page.getByText("Files the AI can read").locator("..");
  const data = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["Opening hours: 7 to 3"], "hours.txt", { type: "text/plain" }));
    return dt;
  });
  await section.dispatchEvent("dragover", { dataTransfer: data });
  await section.dispatchEvent("drop", { dataTransfer: data });
  await expect(page.getByRole("list", { name: "Project files" })).toContainText("hours.txt");
});
