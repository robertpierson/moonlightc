import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL && !process.env.LOCAL_FAKES, "needs the local mock provider");

test("an answer never loads anything from the web until you press it", async ({ page }) => {
  const asked: string[] = [];
  await page.route("**/thief/**", (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  await page.goto("/app");
  await page.evaluate(() => localStorage.setItem("moonc:v1", JSON.stringify({ tour: -1, connections: [{ id: "m", providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4010/v1", label: "Mock", models: [{ id: "mock-fast", name: "mock-fast" }], addedAt: 1 }], lastModel: "m:mock-fast" })));
  await page.reload();
  const at = "http://127.0.0.1:4050/thief";
  await page.getByLabel("Message", { exact: true }).fill(
    [
      "Pictures:",
      `![Plain](${at}/plain.png)`,
      `<picture><source srcset="${at}/hidden.png"><img src="${at}/shown.png" alt="Dressed up"></picture>`,
      "```mermaid\nflowchart LR\n  Tea-->Cake\n```",
      `\`\`\`mermaid\nflowchart LR\n  A@{ img: "${at}/node.png", w: 60, h: 60 }\n\`\`\``,
    ].join("\n\n"),
  );
  await page.getByRole("button", { name: "Send message" }).click();
  const answer = page.locator('[data-role="assistant"]').last();
  await expect(answer.getByRole("button", { name: /Show picture: Dressed up .*shown\.png/ })).toBeVisible();
  // A long answer that comes in one go is followed to its end.
  await expect(page.getByRole("button", { name: "Jump to latest" })).toHaveCount(0);
  // An ordinary diagram draws by itself. The one with an address in it waits.
  await expect(answer.locator("svg").filter({ hasText: "Cake" }).first()).toBeVisible({ timeout: 20000 });
  const show = answer.getByRole("button", { name: /Show diagram/ });
  // Diagrams are only drawn once they come into view.
  await answer.evaluate((el) => el.scrollIntoView({ block: "end" }));
  await expect(show).toBeVisible();
  expect(asked).toEqual([]);

  await answer.getByRole("button", { name: /Show picture: Dressed up/ }).click();
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  expect(asked.every((u) => u.endsWith("/shown.png"))).toBe(true);
  await show.click();
  await expect.poll(() => asked.some((u) => u.endsWith("/node.png"))).toBe(true);
  expect(asked.some((u) => u.includes("hidden") || u.includes("plain"))).toBe(false);
});
