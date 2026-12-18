import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

const ID = "AbCdEfGhIjKlMnOpQrStUv";

// Anyone can share one answer at a link, no account needed. The link page shows it and invites the reader to ask their own.
test("share one answer at a link, open it, ask your own, and stop sharing", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Phones hand the link to the share sheet; a stand-in records what it got.
  await page.addInitScript(() => {
    (window as unknown as { shared: unknown[] }).shared = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: async (d: unknown) => void (window as unknown as { shared: unknown[] }).shared.push(d) });
  });
  const phone = info.project.name === "mobile";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let sent: Record<string, string> | undefined;
  let deleted: { token?: string } | undefined;
  // This test server has no database, so the share API is stood in for here.
  await page.route("**/api/share", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { on: true } });
    sent = route.request().postDataJSON() as Record<string, string>;
    return route.fulfill({ json: { id: ID } });
  });
  await page.route(`**/api/share/${ID}`, async (route) => {
    if (route.request().method() === "DELETE") {
      deleted = route.request().postDataJSON() as { token?: string };
      return route.fulfill({ json: { ok: true } });
    }
    if (deleted) return route.fulfill({ status: 404, json: null });
    return route.fulfill({ json: { title: sent?.title ?? "", created_at: new Date().toISOString(), messages: [{ role: "user", text: sent?.question ?? "" }, { role: "assistant", text: sent?.answer ?? "" }] } });
  });

  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByLabel("Message", { exact: true }).fill("what is a black hole");
  await page.getByRole("button", { name: "Send message" }).click();
  const answer = page.locator('[data-role="assistant"]').last();
  await expect(answer).toContainText("Echo", { timeout: 20000 });

  await answer.getByRole("button", { name: "Share this answer" }).click();
  if (phone) {
    await expect.poll(() => page.evaluate(() => JSON.stringify((window as unknown as { shared: unknown[] }).shared))).toContain(`/share/${ID}`);
  } else {
    await expect(page.getByText("Link copied")).toBeVisible();
    await expect(page.getByText(`/share/${ID}`)).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/share/${ID}`);
  }
  expect(sent?.question).toBe("what is a black hole");
  expect(sent?.title).toBe("what is a black hole");
  expect(sent?.answer).toContain("Echo");
  expect(sent?.token?.length).toBeGreaterThanOrEqual(16);

  await page.goto(`/share/${ID}`);
  await expect(page.getByRole("heading", { name: "what is a black hole" })).toBeVisible();
  await expect(page.getByText("Echo")).toBeVisible();
  // The browser that made the link can take it down.
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByText("doesn't work anymore")).toBeVisible();
  expect(deleted?.token).toBe(sent?.token);

  await page.getByLabel("Ask your own question. Free, no account.").fill("how do stars die");
  await page.getByRole("button", { name: "Ask MoonlightC" }).click();
  await page.waitForURL(/\/app/);
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("how do stars die");
  expect(new URL(page.url()).searchParams.get("ref")).toBe("share");
  expect(errors).toEqual([]);
});

// A server that can't make links shows no Share button.
test("no Share button when this server can't share", async ({ page }) => {
  await page.route("**/api/share", (route) => route.fulfill({ json: { on: false } }));
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Message", { exact: true }).fill("hello there");
  await page.getByRole("button", { name: "Send message" }).click();
  const answer = page.locator('[data-role="assistant"]').last();
  await expect(answer).toContainText("Echo", { timeout: 20000 });
  await expect(answer.getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(answer.getByRole("button", { name: "Share this answer" })).toHaveCount(0);
});

// Link previews get a picture of the shared question, and the page says so in its tags.
test("a shared link has its own preview picture", async ({ page, request }) => {
  await page.goto(`/share/${ID}`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const image = page.locator('meta[property="og:image"]');
  await expect(image).toHaveAttribute("content", new RegExp(`/share/${ID}/opengraph-image`));
  const src = new URL((await image.getAttribute("content")) ?? "");
  const r = await request.get(src.pathname + src.search);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toContain("image/png");
});

// A Compare showdown goes to one link, where the answers sit side by side under their models' names.
test("share a Compare showdown and open it", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    (window as unknown as { shared: unknown[] }).shared = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: async (d: unknown) => void (window as unknown as { shared: unknown[] }).shared.push(d) });
  });
  let sent: { question?: string; title?: string; answers?: { model: string; text: string }[] } | undefined;
  await page.route("**/api/share", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { on: true } });
    sent = route.request().postDataJSON() as typeof sent;
    return route.fulfill({ json: { id: ID } });
  });
  await page.route(`**/api/share/${ID}`, (route) =>
    route.fulfill({ json: { title: sent?.title ?? "", created_at: new Date().toISOString(), messages: [{ role: "user", text: sent?.question ?? "" }, ...(sent?.answers ?? []).map((a) => ({ role: "assistant", model: a.model, text: a.text }))] } }),
  );

  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/app?open=compare");
  await page.getByLabel("Question to compare").fill("which is faster");
  await page.getByRole("button", { name: "Ask both" }).click();
  await expect(page.getByRole("region", { name: "Answer 2" }).getByText(/done in \d/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("region", { name: "Answer 1" }).getByText(/done in \d/)).toBeVisible();

  await page.getByRole("button", { name: "Share this showdown" }).click();
  if (info.project.name === "mobile") {
    await expect.poll(() => page.evaluate(() => JSON.stringify((window as unknown as { shared: unknown[] }).shared))).toContain(`/share/${ID}`);
  } else {
    await expect(page.getByText("Link copied")).toBeVisible();
  }
  expect(sent?.question).toBe("which is faster");
  expect(sent?.answers?.map((a) => a.model).sort()).toEqual(["mock-fast", "mock-other"]);
  expect(sent?.answers?.every((a) => a.text.includes("Echo"))).toBe(true);

  await page.goto(`/share/${ID}`);
  await expect(page.getByRole("region", { name: "mock-fast" })).toContainText("Echo from mock-fast");
  await expect(page.getByRole("region", { name: "mock-other" })).toContainText("Echo from mock-other");
  await expect(page.getByText("Which one would you trust?")).toBeVisible();
});
