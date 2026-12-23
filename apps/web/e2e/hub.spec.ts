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

// The three tabs: Chat (Code lives inside it), Cloud and Agent. Plain words, no icons.
test("the app has Chat, Cloud and Agent tabs, with Code inside Chat", async ({ page }) => {
  await page.goto("/app");
  await openMenu(page);
  const modes = page.getByRole("group", { name: "Mode" }).locator("visible=true");
  await expect(modes.getByRole("button")).toHaveText(["Chat", "Cloud", "Agent"]);
  await expect(modes.locator("svg")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goto("/app?open=code");
  await expect(page).toHaveTitle(/^Code/);
  await openMenu(page);
  await modes.getByRole("button", { name: "Agent" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Agent" })).toBeVisible();
  await expect(page.getByLabel("Your brief")).toContainText(/Good (morning|afternoon|evening)\./);
});

// With no model yet, what you tell the Agent still lands in Tasks, and one tap connects a model.
test("Agent: with no model, messages become tasks and Connect a model opens the key form", async ({ page }) => {
  await page.goto("/app?open=hub");
  await page.getByLabel("Message MoonlightC").fill("Call the dentist tomorrow 10am");
  await page.getByLabel("Message MoonlightC").press("Enter");
  await expect(page.getByRole("log", { name: "Thread" })).toContainText('I put "Call the dentist" in your tasks');
  await expect(page.getByRole("tab", { name: "Tasks 1" })).toBeVisible();
  // The thread is kept on this device.
  await page.goto("/app?open=hub");
  await expect(page.getByRole("log", { name: "Thread" })).toContainText("Call the dentist tomorrow 10am");
  await page.getByRole("button", { name: "Connect a model" }).last().click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});

// Tasks: add with times, tick off, keep after reload, delete, send one to Cloud.
test("Agent: add, finish and keep tasks; send one to Cloud", async ({ page }) => {
  await page.goto("/app?open=hub");
  await expect(page.getByLabel("Your brief")).toContainText("Your list is clear");
  await page.getByRole("tab", { name: "Tasks" }).click();
  await page.getByLabel("New task").fill("Email the landlord");
  await page.getByLabel("New task").press("Enter");
  const list = page.getByRole("list", { name: "Tasks" });
  await expect(list).toContainText("Email the landlord");
  await page.getByRole("tab", { name: "Thread" }).click();
  await expect(page.getByLabel("Your brief")).toContainText("1 thing on your list");

  await page.goto("/app?open=hub");
  await page.getByRole("tab", { name: "Tasks 1" }).click();
  await expect(list).toContainText("Email the landlord");
  await page.getByRole("checkbox", { name: "Done: Email the landlord" }).click();
  await expect(page.getByRole("checkbox", { name: "Done: Email the landlord" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Delete Email the landlord" }).click();
  await expect(page.getByRole("list", { name: "Tasks" })).toHaveCount(0);

  await page.getByLabel("New task").fill("Book the flights");
  await page.getByLabel("New task").press("Enter");
  await page.getByRole("button", { name: "Send to Cloud: Book the flights" }).click();
  await expect(page).toHaveTitle(/^Cloud/);
});

test("Agent: you talk to it in the thread, and Plan my day answers there too", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  const thread = page.getByRole("log", { name: "Thread" });
  await page.getByLabel("Message MoonlightC").fill("what should I do first");
  await page.getByLabel("Message MoonlightC").press("Enter");
  await expect(thread.getByRole("article", { name: "From MoonlightC" }).last()).toContainText("Echo from", { timeout: 20_000 });
  await page.getByRole("tab", { name: "Tasks" }).click();
  await page.getByLabel("New task").fill("Finish the essay");
  await page.getByLabel("New task").press("Enter");
  await page.getByRole("tab", { name: "Thread" }).click();
  // Plan my day stays in the Agent: you see the ask and the answer in the thread.
  await page.getByLabel("Your brief").getByRole("button", { name: "Plan my day" }).click();
  await expect(thread.locator("p", { hasText: /^Plan my day$/ })).toBeVisible();
  await expect(thread.getByRole("article", { name: "From MoonlightC" }).last()).toContainText("Finish the essay", { timeout: 20_000 });
  await expect(page).toHaveTitle(/^Agent/);
});

test("Agent: Plan my day works before any model is connected", async ({ page }) => {
  await page.goto("/app?open=hub");
  await page.getByRole("tab", { name: "Tasks" }).click();
  await page.getByLabel("New task").fill("Finish the essay");
  await page.getByLabel("New task").press("Enter");
  await page.getByRole("tab", { name: "Thread" }).click();
  await page.getByRole("button", { name: "Plan my day" }).click();
  // Chat opens with the plan written in, and a free way to send it (here, the free Google key steps).
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/- Finish the essay/);
  await expect(page.getByRole("region", { name: "Get a free AI" })).toBeVisible();
});

// A task whose time has come pops up once while the app is open, with a way to the Agent.
test("Agent: a reminder pops up when its time comes", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("moonc:hub", JSON.stringify({ tasks: [{ id: "r1", text: "Call the dentist", due: "2020-01-01T09:00", createdAt: 0 }] }));
  });
  await page.goto("/app");
  await expect(page.getByText("Reminder: Call the dentist")).toBeVisible();
  await page.getByRole("button", { name: "Open Agent" }).click();
  await expect(page).toHaveTitle(/^Agent/);
  await expect(page.getByLabel("Your brief")).toContainText("Overdue: Call the dentist");
  await page.reload();
  await expect(page.getByLabel("Message", { exact: true }).or(page.getByLabel("Your brief"))).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByText("Reminder: Call the dentist")).toHaveCount(0);
});

// Like Duet: it offers to work on your list and waits for Allow once. Results land in the thread.
test("Agent: asks first, then works on your list in the background", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  await page.getByRole("tab", { name: "Tasks" }).click();
  for (const t of ["Email the landlord", "Plan the trip"]) {
    await page.getByLabel("New task").fill(t);
    await page.getByLabel("New task").press("Enter");
  }
  await page.getByRole("tab", { name: "Thread" }).click();
  const ask = page.getByRole("article", { name: "Asking first" });
  await expect(ask).toContainText("these 2");
  await ask.getByRole("button", { name: "Not now" }).click();
  await expect(ask).toHaveCount(0);
  // It asks again once the list changes.
  await page.getByRole("tab", { name: "Tasks 2" }).click();
  await page.getByLabel("New task").fill("Renew my passport");
  await page.getByLabel("New task").press("Enter");
  await page.getByRole("tab", { name: "Thread" }).click();
  await ask.getByRole("button", { name: "Allow once" }).click();
  await expect(page.getByText("Your agent worked on 3 tasks.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("article", { name: /^Finished: / })).toHaveCount(3);
  await expect(page.getByRole("article", { name: "Finished: Email the landlord" })).toContainText(/Echo from/);
  if (process.env.MOONC_SHOT) await page.screenshot({ path: process.env.MOONC_SHOT });
  await expect(ask).toHaveCount(0);
  await page.goto("/app?open=hub");
  await expect(page.getByRole("article", { name: /^Finished: / })).toHaveCount(3);
  await page.getByRole("article", { name: "Finished: Plan the trip" }).getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByRole("article", { name: /^Finished: / })).toHaveCount(2);
  await page.getByRole("article", { name: "Finished: Email the landlord" }).getByRole("button", { name: "Continue in chat" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/^About my task "Email the landlord"/);
});

/** Stands in for the microphone, the voice and the camera: "hears" each line in turn, then silence. */
async function fakeCall(page: Page, lines: string[]) {
  await page.addInitScript((lines) => {
    const w = window as unknown as Record<string, unknown>;
    const spoken: string[] = (w.__spoken = []);
    let n = 0;
    class FakeRecognition {
      onstart?: () => void;
      onresult?: (e: unknown) => void;
      onend?: () => void;
      timer?: ReturnType<typeof setTimeout>;
      start() {
        this.timer = setTimeout(() => {
          this.onstart?.();
          const line = lines[n++];
          if (line) this.onresult?.({ results: [[{ transcript: line }]] });
          this.onend?.();
        }, 300);
      }
      abort() {
        clearTimeout(this.timer);
        this.onend?.();
      }
    }
    w.webkitSpeechRecognition = w.SpeechRecognition = FakeRecognition;
    speechSynthesis.speak = (u) => {
      spoken.push(u.text);
      setTimeout(() => (u.onstart?.(new Event("start") as SpeechSynthesisEvent), setTimeout(() => u.onend?.(new Event("end") as SpeechSynthesisEvent), 60)), 10);
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 320;
      c.height = 240;
      const draw = () => c.getContext("2d")!.fillRect(0, 0, Math.random() * 320, 240);
      draw();
      setInterval(draw, 50);
      return c.captureStream(20);
    };
  }, lines);
}

test("Agent: on a call you talk, it answers out loud, and goodbye hangs up", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await fakeCall(page, ["what is the moon", "badkey please", "goodbye"]);
  await connectMock(page);
  await page.goto("/app?open=hub");
  await page.getByRole("button", { name: "Call", exact: true }).click();
  await expect(page.getByRole("region", { name: "Call" })).toBeVisible();
  // Saying goodbye ends the call, and what was said is in the thread.
  await expect(page.getByRole("region", { name: "Call" })).toHaveCount(0, { timeout: 20_000 });
  const thread = page.getByRole("log", { name: "Thread" });
  await expect(thread.getByText("what is the moon", { exact: true })).toBeVisible();
  await expect(thread.getByRole("article", { name: "From MoonlightC" }).filter({ hasText: "Echo from" })).toBeVisible();
  await expect(thread.getByText("goodbye", { exact: true })).toHaveCount(0);
  const spoken = (await page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken)).join(" ");
  expect(spoken).toContain("Echo from");
  // When the model can't answer, the call says why instead of going quiet.
  expect(spoken).toContain("rejected your key");
});

test("Agent: a video call sends what the camera sees, and mute, camera and interrupt work", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await fakeCall(page, ["", "", "what is this, slow"]);
  await connectMock(page);
  await page.goto("/app?open=hub");
  const asked = page.waitForRequest((r) => r.url().endsWith("/api/chat") && (r.postData() ?? "").includes("what is this, slow"));
  await page.getByRole("button", { name: "Video call" }).click();
  const call = page.getByRole("region", { name: "Call" });
  await expect(call.getByLabel("Your camera")).toBeVisible();
  const sent = (await asked).postData()!;
  expect(sent).toContain("data:image/jpeg;base64,");
  expect(sent).toContain("live voice call");
  if (process.env.CALL_SHOT) await page.screenshot({ path: process.env.CALL_SHOT });
  await call.getByRole("button", { name: "Interrupt" }).click();
  await expect(call.getByRole("status")).toHaveText("Listening");
  await call.getByRole("button", { name: "Mute" }).click();
  await expect(call.getByRole("status")).toHaveText("You're muted");
  await call.getByRole("button", { name: "Camera off" }).click();
  await expect(call.getByLabel("Your camera")).toHaveCount(0);
  if (process.env.CALL_SHOT) await page.screenshot({ path: process.env.CALL_SHOT.replace(".png", "-voice.png") });
  await call.getByRole("button", { name: "End call" }).click();
  await expect(call).toHaveCount(0);
  await expect(page.getByRole("log", { name: "Thread" })).toContainText("what is this, slow");
});

// On phones the tabs also sit at the bottom, so switching doesn't need the menu.
test("a phone switches Chat, Cloud and Agent from the bottom", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phones only");
  await page.goto("/app");
  const tabs = page.getByRole("navigation", { name: "Tabs" });
  const tab = (name: string) => tabs.getByRole("button", { name, exact: true });
  await expect(tabs.getByRole("button")).toHaveText(["Chat", "Cloud", "Agent"]);
  await expect(tab("Chat")).toHaveAttribute("aria-current", "page");
  await tab("Agent").click({ timeout: 8000 });
  await expect(page.getByRole("heading", { level: 1, name: "Agent" })).toBeVisible();
  await expect(tab("Agent")).toHaveAttribute("aria-current", "page");
  await tab("Cloud").click({ timeout: 8000 });
  await expect(page.getByRole("heading", { name: "What should I work on?" })).toBeVisible();
  await tab("Chat").click({ timeout: 8000 });
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
  for (const open of ["code", "compare"]) {
    await test.step(open, async () => {
      await page.goto(`/app?open=${open}`);
      await expect(tab("Chat")).toHaveAttribute("aria-current", "page");
      await tab("Agent").click({ timeout: 8000 });
      await expect(page.getByRole("heading", { level: 1, name: "Agent" })).toBeVisible();
    });
  }
});

test("wide screens keep the tabs in the sidebar only", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "wide screens only");
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Tabs" })).toBeHidden();
});
