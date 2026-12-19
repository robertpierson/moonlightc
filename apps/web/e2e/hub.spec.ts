import { expect, test, type Page } from "@playwright/test";
import { openMenu } from "./helpers";

let pageErrors: string[] = [];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
});
test.afterEach(() => expect(pageErrors).toEqual([]));

async function connectMock(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
}

// The three tabs: Chat (Code lives inside it), Agent and Today.
test("the app has Chat, Agent and Today tabs, with Code inside Chat", async ({ page }) => {
  await page.goto("/app");
  await openMenu(page);
  const modes = page.getByRole("group", { name: "Mode" }).locator("visible=true");
  await expect(modes.getByRole("button")).toHaveText(["Chat", "Agent", "Today"]);
  // Code opens from the command palette now (and the chat sidebar's "+" menu).
  await page.keyboard.press("Escape");
  await page.goto("/app?open=code");
  await expect(page).toHaveTitle(/^Code/);
  await openMenu(page);
  await modes.getByRole("button", { name: "Today" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (morning|afternoon|evening)$/);
});

// With no model yet, the Hub points straight at Chat's free ways to start.
test("Hub: with no model, one tap leads to starting free", async ({ page }) => {
  await page.goto("/app?open=hub");
  await page.getByLabel("What do you want to get done?").fill("Plan a trip");
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page).toHaveTitle(/^Chat/);
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});

// Hub keeps your own list, gives a short brief, and starts work in the other tabs.
test("Hub: add, finish and keep tasks; jump into Agent", async ({ page }) => {
  await page.goto("/app?open=hub");
  await expect(page.getByLabel("Your brief")).toContainText("Your list is clear");
  await test.step("ideas fill the boxes without adding or sending anything", async () => {
    const ideas = page.getByRole("group", { name: "Ideas to start with" });
    await ideas.getByRole("button", { name: "Turn my meeting notes into action items" }).click({ timeout: 8000 });
    await expect(page.getByLabel("What do you want to get done?")).toHaveValue("Turn my meeting notes into action items");
    await expect(ideas).toHaveCount(0);
    await page.getByLabel("What do you want to get done?").fill("");
    await page.getByRole("tab", { name: "Agent task" }).click();
    await expect(ideas).toContainText("Research the best laptops");
    await page.getByRole("tab", { name: "Session" }).click();
    await page.getByRole("group", { name: "List examples" }).getByRole("button", { name: "Call the dentist tomorrow 10am" }).click({ timeout: 8000 });
    await expect(page.getByLabel("New task")).toHaveValue("Call the dentist tomorrow 10am");
    await expect(page.getByRole("list", { name: "Tasks" })).toHaveCount(0);
  });
  await page.getByLabel("New task").fill("Email the landlord");
  await page.getByLabel("New task").press("Enter");
  const list = page.getByRole("list", { name: "Tasks" });
  await expect(list).toContainText("Email the landlord");
  await expect(page.getByLabel("Your brief")).toContainText("1 thing on your list");

  // The list is kept on this device: it's still there after the page loads again.
  await page.goto("/app?open=hub");
  await expect(list).toContainText("Email the landlord");
  await page.getByRole("checkbox", { name: "Done: Email the landlord" }).click();
  await expect(page.getByRole("checkbox", { name: "Done: Email the landlord" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByLabel("Your brief")).toContainText("Your list is clear");
  await page.getByRole("button", { name: "Delete Email the landlord" }).click();
  await expect(page.getByRole("list", { name: "Tasks" })).toHaveCount(0);

  await page.getByRole("tab", { name: "Agent task" }).click();
  await page.getByLabel("What do you want to get done?").fill("Book the flights");
  await page.getByRole("button", { name: "Start agent task" }).click();
  await expect(page).toHaveTitle(/^Agent/);
});

test("Hub: the AI plans your day from your list", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  await page.getByLabel("New task").fill("Finish the essay");
  await page.getByLabel("New task").press("Enter");
  await page.getByRole("button", { name: "Plan my day" }).click();
  // Plan my day sends the request in a new session, with the list in it.
  await expect(page).toHaveTitle(/^Chat/);
  await expect(page.getByText(/^Plan my day\./).locator("visible=true").first()).toBeVisible();
  await expect(page.getByText(/- Finish the essay/).first()).toBeVisible();
});

test("Hub: Plan my day works before any model is connected", async ({ page }) => {
  await page.goto("/app?open=hub");
  await page.getByLabel("New task").fill("Finish the essay");
  await page.getByLabel("New task").press("Enter");
  // Handing a task to the agent is offered too; the agent screen has the same free ways to start.
  await expect(page.getByRole("button", { name: "Ask the agent to do: Finish the essay" })).toBeVisible();
  await page.getByRole("button", { name: "Plan my day" }).click();
  // Chat opens with the plan written in, and a free way to send it (here, the free Google key steps).
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/- Finish the essay/);
  await expect(page.getByLabel("Message", { exact: true })).toHaveAttribute("placeholder", "Type a question, then start free above");
  await expect(page.getByRole("region", { name: "Get a free AI" })).toBeVisible();
});

// A task whose time has come pops up once while the app is open, with a way to the Hub.
test("Hub: a reminder pops up when its time comes", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("moonc:hub", JSON.stringify({ tasks: [{ id: "r1", text: "Call the dentist", due: "2020-01-01T09:00", createdAt: 0 }] }));
  });
  await page.goto("/app");
  await expect(page.getByText("Reminder: Call the dentist")).toBeVisible();
  await page.getByRole("button", { name: "Open Hub" }).click();
  await expect(page).toHaveTitle(/^Today/);
  await expect(page.getByRole("list", { name: "Tasks" })).toContainText("Call the dentist");
  // It only reminds once.
  await page.reload();
  await expect(page.getByLabel("Message", { exact: true }).or(page.getByLabel("Your brief"))).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByText("Reminder: Call the dentist")).toHaveCount(0);
});

// Like a helper that works while you're busy: the AI takes each open task in the background and keeps what it did.
test("Hub: the AI works on your list in the background", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  for (const t of ["Email the landlord", "Plan the trip"]) {
    await page.getByLabel("New task").fill(t);
    await page.getByLabel("New task").press("Enter");
  }
  await page.getByRole("button", { name: "Work on my list" }).click();
  await expect(page.getByText("The AI worked on 2 tasks.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/What the AI did/)).toHaveCount(2);
  await page.getByText(/What the AI did/).first().click();
  await expect(page.getByText(/Echo from .*Email the landlord/)).toBeVisible();
  if (process.env.MOONC_SHOT) await page.screenshot({ path: process.env.MOONC_SHOT });
  await expect(page.getByLabel("Your brief")).toContainText("the AI worked on 2");
  // Nothing left to work on: the button goes away until there's a new task.
  await expect(page.getByRole("button", { name: "Work on my list" })).toHaveCount(0);
  // It's kept with the task.
  await page.goto("/app?open=hub");
  await expect(page.getByText(/What the AI did/)).toHaveCount(2);
  await page.getByText(/What the AI did/).first().click();
  await page.getByRole("button", { name: "Continue in a session" }).first().click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/^About my task "Email the landlord"/);
});

// On phones the tabs also sit at the bottom, so switching doesn't need the menu.
test("a phone switches Chat, Agent and Today from the bottom, with All chats inside Today", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phones only");
  await page.goto("/app");
  const tabs = page.getByRole("navigation", { name: "Tabs" });
  const tab = (name: string) => tabs.getByRole("button", { name, exact: true });
  await expect(tabs.getByRole("button")).toHaveText(["Chat", "Agent", "Today"]);
  await expect(tab("Chat")).toHaveAttribute("aria-current", "page");
  await test.step("Today", async () => {
    await tab("Today").click({ timeout: 8000 });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (morning|afternoon|evening)$/);
    await expect(tab("Today")).toHaveAttribute("aria-current", "page");
  });
  await test.step("All chats, inside Today", async () => {
    await page.getByRole("tablist", { name: "In Today" }).getByRole("tab", { name: "All chats" }).click({ timeout: 8000 });
    await expect(page.getByRole("heading", { name: "All chats" })).toBeVisible();
    await expect(tab("Today")).toHaveAttribute("aria-current", "page");
    await page.getByRole("tablist", { name: "In Today" }).getByRole("tab", { name: "Today" }).click({ timeout: 8000 });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (morning|afternoon|evening)$/);
  });
  await test.step("Agent", async () => {
    await tab("Agent").click({ timeout: 8000 });
    await expect(page.getByRole("heading", { name: "What should the agent do?" })).toBeVisible();
    await expect(tab("Agent")).toHaveAttribute("aria-current", "page");
  });
  await test.step("Chat", async () => {
    await tab("Chat").click({ timeout: 8000 });
    await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
    await expect(tab("Chat")).toHaveAttribute("aria-current", "page");
  });
  // Code and Compare sit inside Chat, and the tabs stay so there's always a way out.
  for (const open of ["code", "compare"]) {
    await test.step(open, async () => {
      await page.goto(`/app?open=${open}`);
      await expect(tab("Chat")).toHaveAttribute("aria-current", "page");
      await tab("Today").click({ timeout: 8000 });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (morning|afternoon|evening)$/);
    });
  }
});

test("wide screens keep the tabs in the sidebar only", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "wide screens only");
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Tabs" })).toBeHidden();
});
