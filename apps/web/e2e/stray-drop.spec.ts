import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

// The browser's own response to an unhandled file drop is to open the file in place of the app.
const dropOn = (selector: string) =>
  `(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["hi"], "note.txt", { type: "text/plain" }));
    const el = document.querySelector(${JSON.stringify(selector)});
    const over = new DragEvent("dragover", { dataTransfer: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(over);
    const drop = new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(drop);
    return over.defaultPrevented && drop.defaultPrevented;
  })()`;

test("a file dropped outside the chat doesn't replace the app", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await openMenu(page);
  await page.getByRole("button", { name: "Studio" }).click();
  await expect(page.getByRole("button", { name: "Add a key" })).toBeVisible();
  expect(await page.evaluate(dropOn("main"))).toBe(true);
  await expect(page).toHaveURL(/\/app/);
});
