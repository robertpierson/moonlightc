import { expect, test } from "@playwright/test";

const ID = "CountCountCountCount01";
const KIT = "KitCountKitCount0001";
const TOKEN = "secret-token-secret-token";

// The person who made a link sees how many people opened it. Nobody else sees the number.
test("your own shared answer says how many opened it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let asked: { kind?: string; id?: string; token?: string } | undefined;
  await page.addInitScript(
    ([id, token]) => localStorage.setItem("moonc:my-shares", JSON.stringify([{ id, token, title: "why is the sky blue", at: 1 }])),
    [ID, TOKEN],
  );
  await page.route(`**/api/share/${ID}`, (route) =>
    route.fulfill({ json: { title: "why is the sky blue", created_at: new Date().toISOString(), messages: [{ role: "user", text: "why is the sky blue" }, { role: "assistant", text: "Light scatters." }] } }),
  );
  await page.route("**/api/opens", (route) => {
    asked = route.request().postDataJSON() as typeof asked;
    return route.fulfill({ json: { opens: 3 } });
  });
  await page.goto(`/share/${ID}`);
  await expect(page.getByText("Opened by 3 people")).toBeVisible();
  expect(asked).toEqual({ kind: "answer", id: ID, token: TOKEN });
  // Your own visit isn't counted as an open.
  expect(await page.evaluate(() => localStorage.getItem("moonc:opened"))).toBeNull();
  expect(errors).toEqual([]);
});

test("someone else's shared answer shows no count and is counted once", async ({ page }) => {
  let looked = false;
  await page.route(`**/api/share/${ID}`, (route) =>
    route.fulfill({ json: { title: "why is the sky blue", created_at: new Date().toISOString(), messages: [{ role: "assistant", text: "Light scatters." }] } }),
  );
  await page.route("**/api/opens", (route) => {
    looked = true;
    return route.fulfill({ json: { opens: 3 } });
  });
  await page.goto(`/share/${ID}`);
  await expect(page.getByText("Light scatters.")).toBeVisible();
  await expect(page.getByText(/Opened by|Nobody has opened/)).toHaveCount(0);
  expect(looked).toBe(false);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("moonc:opened"))).toContain(ID);
});

test("your own shared kit says when nobody has opened it yet", async ({ page }) => {
  await page.addInitScript(
    ([id, token]) => localStorage.setItem("moonc:my-shares", JSON.stringify([{ id, token, title: "Bio quiz", at: 1 }])),
    [KIT, TOKEN],
  );
  await page.route(`**/api/kit/${KIT}`, (route) =>
    route.fulfill({ json: { name: "Bio quiz", about: "Cells", instructions: "Quiz me on cells.", created_at: new Date().toISOString() } }),
  );
  await page.route("**/api/opens", (route) => route.fulfill({ json: { opens: 0 } }));
  await page.goto(`/kits/${KIT}`);
  await expect(page.getByRole("heading", { name: "Bio quiz" })).toBeVisible();
  await expect(page.getByText("Nobody has opened it yet.")).toBeVisible();
});

// A user is someone who sent a message. The browser remembers where it first came from and marks its first send.
test("the first message is noted once, with where you came from", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await page.goto("/app?ref=hn");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("moonc:ref"))).toBe("hn");
  expect(await page.evaluate(() => localStorage.getItem("moonc:first-sent"))).toBeNull();
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Message", { exact: true }).fill("hello there");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("Echo", { timeout: 20000 });
  expect(await page.evaluate(() => localStorage.getItem("moonc:first-sent"))).toBe("1");
  // Visiting again from somewhere else doesn't change where you first came from.
  await page.goto("/app?ref=reddit");
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("moonc:ref"))).toBe("hn");
});
