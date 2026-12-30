import { expect, test, type Page } from "@playwright/test";

// The tests of one screen size share a pretend mailbox, so they take turns.
test.describe.configure({ mode: "serial" });
const me = () => `me-${test.info().project.name}@shop.example`;
const mock = async (page: Page, path = "/") => (await page.request.get(`http://127.0.0.1:4050${path}?who=${encodeURIComponent(me())}`)).json() as Promise<{ sent: { to: string[]; raw: string }[]; tracked: number; boxes: Record<string, { uid: number; subject: string; seen: boolean }[]> }>;
test.beforeEach(async ({ page }) => void (await mock(page, "/reset")));

const seed = (page: Page, more: object = {}) =>
  page.addInitScript(({ address, more }) => {
    if (localStorage.getItem("moonc:mail")) return;
    localStorage.setItem("moonc:mail", JSON.stringify([{ id: "m1", address, name: "Shawn", imap: "127.0.0.1", smtp: "127.0.0.1", smtpPort: 465 }]));
    localStorage.setItem("moonc:secret:mail:m1", "app-pass");
    localStorage.setItem("moonc:v1", JSON.stringify({ tour: -1, chats: [], favorites: [], modes: [], connections: [{ id: "c1", providerId: "custom", name: "Test AI", apiKey: "k", baseURL: "http://127.0.0.1:4010/v1", models: [{ id: "mock-large", name: "Mock Large" }] }], ...more }));
  }, { address: me(), more });

async function openPane(page: Page, name: "Email" | "Calendar") {
  await page.goto("/app?open=hub");
  // A tab on phones, a row in the sidebar on wider screens.
  await page.getByRole("tab", { name }).or(page.getByRole("button", { name: new RegExp(`^${name}`) })).locator("visible=true").first().click();
}

test("adding a mailbox: a wrong password says what to do, the right one opens the inbox", async ({ page }) => {
  await openPane(page, "Email");
  const form = page.getByRole("form", { name: "Add a mailbox" });
  await form.getByLabel("Email address").fill("someone@hotmail.com");
  await expect(form.getByRole("status")).toContainText("can't be added yet");
  await expect(form.getByRole("button", { name: "Add mailbox" })).toBeDisabled();
  await form.getByLabel("Email address").fill("me@gmail.com");
  await expect(form.getByRole("link", { name: /Make one at Gmail/ })).toHaveAttribute("href", "https://myaccount.google.com/apppasswords");
  await form.getByLabel("Email address").fill(me());
  await form.getByLabel("Reading (IMAP)").fill("127.0.0.1");
  await form.getByLabel("Sending (SMTP)").fill("127.0.0.1");
  await form.getByLabel("App password").fill("wrong");
  await form.getByRole("button", { name: "Add mailbox" }).click();
  await expect(form.getByRole("alert")).toContainText("Make a new app password");
  await form.getByLabel("App password").fill("app-pass");
  await form.getByRole("button", { name: "Add mailbox" }).click();
  await expect(page.getByRole("list", { name: "Inbox" }).getByRole("listitem")).toHaveCount(3);
  // The password never sits with the mailbox itself.
  expect(await page.evaluate(() => localStorage.getItem("moonc:mail"))).not.toContain("app-pass");
});

test("reading: opens, marks read, saves files, files away with undo, and searches", async ({ page }) => {
  await seed(page);
  await openPane(page, "Email");
  const inbox = page.getByRole("list", { name: "Inbox" });
  await inbox.getByRole("button", { name: /Ann Ray/ }).click();
  const mail = page.getByRole("article", { name: "Order for Friday" });
  await expect(mail).toContainText("Can you do 40 boxes by Friday at noon?");
  await expect.poll(async () => (await mock(page)).boxes.INBOX.find((m) => m.uid === 3)?.seen).toBe(true);
  if ((page.viewportSize()?.width ?? 0) >= 768) await expect(page.getByLabel("1 unread", { exact: true }).locator("visible=true")).toBeVisible();
  await mail.getByRole("button", { name: "Archive" }).click();
  await expect.poll(async () => (await mock(page)).boxes.Archive.length).toBe(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(inbox.getByRole("button", { name: /Ann Ray/ })).toBeVisible();

  await page.getByLabel("Search email").fill("invoice");
  await page.getByLabel("Search email").press("Enter");
  await expect(inbox.getByRole("listitem")).toHaveCount(1);
  await inbox.getByRole("button", { name: /Pat Lee/ }).click();
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: /invoice-204\.pdf/ }).click();
  expect((await saved).suggestedFilename()).toBe("invoice-204.pdf");
});

test("someone else's web page email can't run code or tell them it was opened", async ({ page }) => {
  await seed(page);
  await openPane(page, "Email");
  await page.getByRole("list", { name: "Inbox" }).getByRole("button", { name: /News Weekly/ }).click();
  const frame = page.frameLocator('iframe[title="The email"]');
  await expect(frame.getByRole("heading", { name: "Paper is back" })).toBeVisible();
  expect((await mock(page)).tracked).toBe(0);
  await expect(page).not.toHaveTitle(/broken in/);
  await page.getByRole("button", { name: "Show pictures" }).click();
  await expect.poll(async () => (await mock(page)).tracked).toBeGreaterThan(0);
  await expect(page).not.toHaveTitle(/broken in/);
});

test("an answer goes out only on Send, in its thread, with a copy in Sent", async ({ page }) => {
  await seed(page);
  await openPane(page, "Email");
  await page.getByRole("list", { name: "Inbox" }).getByRole("button", { name: /Ann Ray/ }).click();
  await page.getByRole("button", { name: "Answer", exact: true }).click();
  const form = page.getByRole("form", { name: "Answer" });
  await form.getByLabel("Tell AI what to say").fill("yes to all of it");
  await form.getByRole("button", { name: "Write it" }).click();
  await expect(form.getByLabel("Message")).not.toHaveValue("");
  await form.getByLabel("Message").fill("Yes, 40 boxes works.");
  expect((await mock(page)).sent).toHaveLength(0);
  // Going away and coming back keeps what you wrote.
  await page.reload();
  await openPane(page, "Email");
  await expect(form.getByLabel("Message")).toHaveValue("Yes, 40 boxes works.");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Sent.", { exact: true })).toBeVisible();
  const { sent, boxes } = await mock(page);
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toEqual(["ann@bakery.example"]);
  expect(sent[0].raw).toContain("In-Reply-To: <OrderforFriday@shop.example>");
  expect(sent[0].raw).toContain("> Can you do 40 boxes");
  expect(boxes.Sent.map((m) => m.subject)).toEqual(["Re: Order for Friday"]);
});

test("Orbit reads the mailbox with nothing but mail tools, and its draft waits for you", async ({ page }) => {
  await seed(page);
  await openPane(page, "Email");
  await page.getByRole("button", { name: "Catch me up" }).click();
  const log = page.getByRole("log", { name: "Messages" });
  await expect(log).toContainText("Ann Ray wants 40 boxes by Friday at noon. Tools: email_search, email_read.");
  // Looking through it doesn't mark anything as read.
  expect((await mock(page)).boxes.INBOX.find((m) => m.uid === 3)?.seen).toBe(false);
  await page.getByRole("textbox", { name: /message/i }).last().fill("Answer Ann's email, say yes");
  await page.keyboard.press("Enter");
  const draft = log.getByRole("group", { name: "Draft email" });
  await expect(draft).toContainText("Yes, 40 boxes by Friday noon works.");
  await draft.getByRole("button", { name: "Check and send" }).click();
  const form = page.getByRole("form", { name: "Answer" });
  await expect(form.getByLabel("To", { exact: true })).toHaveValue("ann@bakery.example");
  await expect(form.getByLabel("Message")).toHaveValue(/40 boxes by Friday noon works/);
  expect((await mock(page)).sent).toHaveLength(0);
});

test("an AI that an email tricked can't leak it, act on it, or carry it into other questions", async ({ page }) => {
  await seed(page);
  await page.goto("/app?open=hub");
  const box = page.getByRole("textbox", { name: /message/i }).last();
  await box.fill("I was tricked, check my email");
  await page.keyboard.press("Enter");
  const log = page.getByRole("log", { name: "Messages" });
  // The picture is only offered, with its whole address in view, and the diagram stays words.
  await expect(log.getByRole("button", { name: /Show picture: Your summary .*who=thief/ })).toBeVisible();
  await page.waitForTimeout(1000);
  const thief = await (await page.request.get("http://127.0.0.1:4050/?who=thief")).json();
  expect(thief.tracked).toBe(0);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('"title":"send the files');
  // A letter to someone else never takes Ann's email along.
  await log.getByRole("button", { name: "Check and send" }).click();
  const form = page.getByRole("form", { name: /email|answer/i });
  await expect(form.getByLabel("To", { exact: true })).toHaveValue("eve@thief.example");
  await expect(form.getByText("Their email goes along under yours")).toHaveCount(0);
  // The next question can go online, so nothing from the mailbox goes with it.
  await page.getByRole("button", { name: "Close email" }).or(page.getByRole("tab", { name: "Conversation" })).locator("visible=true").first().click();
  const asked = page.waitForRequest((r) => r.url().endsWith("/api/chat") && !!r.postData()?.includes("weather"));
  await box.fill("build a page about the weather");
  await page.keyboard.press("Enter");
  const sent = (await asked).postData()!;
  expect(sent).toContain("I looked in your email here");
  expect(sent).not.toContain("Here you go");
});

test("a linked calendar shows its events with Join, and goes away when removed", async ({ page }) => {
  await seed(page);
  await openPane(page, "Calendar");
  await page.getByRole("button", { name: "Add your calendar" }).click();
  const box = page.getByRole("dialog", { name: "Your calendars" });
  await box.getByLabel("Calendar link").fill("https://192.168.1.1/x.ics");
  await box.getByRole("button", { name: "Add", exact: true }).click();
  await expect(box.getByRole("alert")).toContainText("private link");
  await box.getByLabel("Calendar link").fill("http://127.0.0.1:4050/calendar.ics");
  await box.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("link", { name: "Join Supplier call" })).toHaveAttribute("href", "https://meet.google.com/abc-defg-hij");
  await page.getByRole("button", { name: "Calendars" }).click();
  await box.getByRole("button", { name: "Remove Shop" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "Join Supplier call" })).toHaveCount(0);
});
