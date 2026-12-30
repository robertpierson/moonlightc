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
test("the app has Chat, Cloud and Orbit tabs, with Code inside Chat", async ({ page }) => {
  await page.goto("/app");
  await openMenu(page);
  const modes = page.getByRole("group", { name: "Mode" }).locator("visible=true");
  await expect(modes.getByRole("button")).toHaveText(["Chat", "Cloud", "Orbit"]);
  await expect(modes.locator("svg")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goto("/app?open=code");
  await expect(page).toHaveTitle(/^Code/);
  await openMenu(page);
  await modes.getByRole("button", { name: "Orbit" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Stjarna Orbit" })).toBeVisible();
  await expect(page.getByLabel("Your brief")).toContainText(/Good (morning|afternoon|evening)\./);
});

/** The Tasks list in the sidebar (behind its own tab on phones). */
async function tasksPane(page: Page) {
  // Wait for the tab to render first: on a phone the list sits behind its own tab.
  await page.getByRole("heading", { level: 1, name: "Stjarna Orbit" }).waitFor({ state: "attached" });
  const tab = page.getByRole("tab", { name: /^Tasks/ });
  if (await tab.isVisible()) await tab.click();
  return page.getByRole("complementary", { name: "Tasks" });
}
/** The task you opened, beside the conversation (in the Tasks tab on phones). */
const openTask = (page: Page) => page.getByRole("complementary", { name: "Open task" });
async function talkPane(page: Page) {
  await page.getByRole("heading", { level: 1, name: "Stjarna Orbit" }).waitFor({ state: "attached" });
  const tab = page.getByRole("tab", { name: "Conversation" });
  if (await tab.isVisible()) await tab.click();
  return page.getByRole("log", { name: "Messages" });
}

// With no model yet, what you tell it still lands in Tasks, and one tap connects a model.
test("Orbit: with no model, messages become tasks and Connect a model opens the key form", async ({ page }) => {
  await page.goto("/app?open=hub");
  await page.getByLabel("Message Stjarna").fill("Call the dentist tomorrow 10am");
  await page.getByLabel("Message Stjarna").press("Enter");
  await expect(await talkPane(page)).toContainText('I put "Call the dentist" in your tasks');
  await expect((await tasksPane(page)).getByRole("list", { name: "To do" })).toContainText("Call the dentist");
  // The conversation is kept on this device.
  await page.goto("/app?open=hub");
  await expect(await talkPane(page)).toContainText("Call the dentist tomorrow 10am");
  await page.getByRole("button", { name: "Connect a model" }).last().click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});

// Tasks: add with times, open one, mark it done, keep after reload, delete, hand one to Cloud.
test("Orbit: add, finish and keep tasks; hand one to Cloud", async ({ page }) => {
  await page.goto("/app?open=hub");
  await expect(page.getByLabel("Your brief")).toContainText("Your list is clear");
  let pane = await tasksPane(page);
  await pane.getByLabel("New task").fill("Email the landlord");
  await pane.getByLabel("New task").press("Enter");
  await expect(pane.getByRole("list", { name: "To do" })).toContainText("Email the landlord");
  await talkPane(page);
  await expect(page.getByLabel("Your brief")).toContainText("1 thing on your list");

  await page.goto("/app?open=hub");
  pane = await tasksPane(page);
  await pane.getByRole("button", { name: "Email the landlord" }).click();
  await expect(openTask(page).getByRole("article", { name: "Task: Email the landlord" })).toContainText("To do");
  await openTask(page).getByRole("button", { name: "Mark done" }).click();
  await expect(openTask(page).getByRole("article", { name: "Task: Email the landlord" })).toContainText("Done");
  await openTask(page).getByRole("button", { name: "Delete" }).click();
  await expect(pane.getByRole("list", { name: "Done" })).toHaveCount(0);

  await pane.getByLabel("New task").fill("Book the flights");
  await pane.getByLabel("New task").press("Enter");
  await pane.getByRole("button", { name: "Book the flights" }).click();
  await openTask(page).getByRole("button", { name: "Do it in Cloud" }).click();
  await expect(page).toHaveTitle(/^Cloud/);
});

test("Orbit: you text it in the conversation, and Plan my day answers there too", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  const talk = await talkPane(page);
  await page.getByLabel("Message Stjarna").fill("what should I do first");
  await page.getByLabel("Message Stjarna").press("Enter");
  await expect(talk.getByRole("article", { name: "From Stjarna" }).last()).toContainText("Echo from", { timeout: 20_000 });
  const pane = await tasksPane(page);
  await pane.getByLabel("New task").fill("Finish the essay");
  await pane.getByLabel("New task").press("Enter");
  await talkPane(page);
  // Plan my day stays in the conversation: you see the ask and the answer in the conversation.
  await page.getByLabel("Your brief").getByRole("button", { name: "Plan my day" }).click();
  await expect(talk.locator("p", { hasText: /^Plan my day$/ })).toBeVisible();
  await expect(talk.getByRole("article", { name: "From Stjarna" }).last()).toContainText("Finish the essay", { timeout: 20_000 });
  await expect(page).toHaveTitle(/^Stjarna Orbit/);
});

test("Orbit: Plan my day works before any model is connected", async ({ page }) => {
  await page.goto("/app?open=hub");
  const pane = await tasksPane(page);
  await pane.getByLabel("New task").fill("Finish the essay");
  await pane.getByLabel("New task").press("Enter");
  await talkPane(page);
  await page.getByRole("button", { name: "Plan my day" }).click();
  // Chat opens with the plan written in, and a free way to send it (here, the free Google key steps).
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/- Finish the essay/);
  await expect(page.getByRole("region", { name: "Get a free AI" })).toBeVisible();
});

// A task whose time has come pops up once while the app is open, with a way to Orbit.
test("Orbit: a reminder pops up when its time comes", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("moonc:hub", JSON.stringify({ tasks: [{ id: "r1", text: "Call the dentist", due: "2020-01-01T09:00", createdAt: 0 }] }));
  });
  await page.goto("/app");
  await expect(page.getByText("Reminder: Call the dentist")).toBeVisible();
  await page.getByRole("button", { name: "Open Orbit" }).click();
  await expect(page).toHaveTitle(/^Stjarna Orbit/);
  await expect(page.getByLabel("Your brief")).toContainText("Overdue: Call the dentist");
  await page.reload();
  await expect(page.getByLabel("Message", { exact: true }).or(page.getByLabel("Your brief"))).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByText("Reminder: Call the dentist")).toHaveCount(0);
});

// Like texting an assistant: ask for something that takes work and it starts a job in the background, keeps talking,
// and says when it's done. The result waits in Tasks.
test("Orbit: a job runs in the background and its result waits in Tasks", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  const talk = await talkPane(page);
  // The mock model repeats what it's sent, so this line comes back as the agent starting a job.
  await page.getByLabel("Message Stjarna").fill("JOB: Plan the trip :: plan a three day trip to Austin");
  await page.getByLabel("Message Stjarna").press("Enter");
  await expect(talk.getByRole("button", { name: "Follow it" })).toBeVisible({ timeout: 20_000 });
  await expect(talk.getByText(/^Done: Plan the trip\./)).toBeVisible({ timeout: 30_000 });
  // You can keep talking while it works, and the result waits in Tasks.
  const pane = await tasksPane(page);
  await expect(pane.getByRole("list", { name: "Ready for you" })).toContainText("Plan the trip");
  await pane.getByRole("button", { name: "Plan the trip" }).click();
  const job = openTask(page).getByRole("article", { name: "Task: Plan the trip" });
  await expect(job).toContainText("plan a three day trip to Austin");
  await expect(job).toContainText(/Echo from/);
  if (process.env.MOONC_SHOT) await page.screenshot({ path: process.env.MOONC_SHOT });
  // Asking for a change runs it again with what you said.
  await openTask(page).getByLabel("Tell it more").fill("make it two days");
  await openTask(page).getByRole("button", { name: "Send" }).click();
  await expect(job).toContainText("They said: make it two days", { timeout: 30_000 });
  await openTask(page).getByRole("button", { name: "Mark done" }).click();
  await openTask(page).getByRole("button", { name: "Close" }).click();
  await expect(pane.getByRole("list", { name: "Ready for you" })).toHaveCount(0);
  // Kept after a reload.
  await page.goto("/app?open=hub");
  await expect(await talkPane(page)).toContainText("Done: Plan the trip.");
});

// Bigger work is split between helpers, checked and put together, and every step shows in the conversation.
test("Orbit: a job is split between helpers and comes back as one result", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  const talk = await talkPane(page);
  await page.getByLabel("Message Stjarna").fill("JOB: Austin trip :: split-me, plan a trip to Austin");
  await page.getByLabel("Message Stjarna").press("Enter");
  const team = talk.getByRole("list", { name: "Who's doing what" });
  await expect(team).toContainText("Find flights", { timeout: 20_000 });
  await expect(team).toContainText("Pick a hotel");
  await expect(talk.getByText("Both pieces are in. The trip is planned.")).toBeVisible({ timeout: 30_000 });
  await expect(team.getByText("Done", { exact: true })).toHaveCount(2);
});

// When a job needs an answer, texting back is the answer.
test("Orbit: texting back answers a job's question", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  const talk = await talkPane(page);
  await page.getByLabel("Message Stjarna").fill("JOB: Book the dentist :: ask-me first");
  await page.getByLabel("Message Stjarna").press("Enter");
  await expect(talk.getByText("Which day works?")).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Message Stjarna").fill("Friday");
  await page.getByLabel("Message Stjarna").press("Enter");
  await expect(talk.getByText("Booked for Friday.")).toBeVisible({ timeout: 20_000 });
});

// It's still a normal chat: pick any model you connected, and send files along.
test("Orbit: pick a model and send a file", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  const talk = await talkPane(page);
  const model = page.getByRole("combobox", { name: "Model for Orbit" });
  await model.click();
  await page.getByRole("option", { name: /mock-other/ }).click();
  await expect(model).toContainText("mock-other");
  await page.getByLabel("Files to add").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("the code word is lighthouse") });
  await expect(page.getByRole("list", { name: "Files to send" })).toContainText("notes.txt");
  await page.getByLabel("Message Stjarna").fill("what is the code word");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("list", { name: "Files to send" })).toHaveCount(0);
  const answer = talk.getByRole("article", { name: "From Stjarna" }).last();
  await expect(answer).toContainText("Echo from mock-other", { timeout: 20_000 });
  await expect(answer).toContainText("lighthouse");
  await page.goto("/app?open=hub");
  await expect(model).toContainText("mock-other");
});

// Jobs that repeat run on their own while the app is open; the morning brief can be moved or turned off.
test("Orbit: a repeating job is set up from the conversation and can be stopped", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await connectMock(page);
  await page.goto("/app?open=hub");
  await talkPane(page);
  await page.getByLabel("Message Stjarna").fill("REPEAT: every day at 8am :: AI news :: summarize the day's AI news");
  await page.getByLabel("Message Stjarna").press("Enter");
  await expect(page.getByText("Added to Tasks: AI news (every day at 08:00)")).toBeVisible({ timeout: 20_000 });
  const today = await calendar(page);
  await expect(today).toContainText("AI news");
  await expect(today).toContainText("Orbit does it, every day");
  await today.getByLabel("Morning brief time").fill("07:30");
  await page.goto("/app?open=hub");
  const again = await calendar(page);
  await expect(again.getByLabel("Morning brief time")).toHaveValue("07:30");
  await again.getByRole("button", { name: "Remove AI news" }).click();
  await expect(again).not.toContainText("AI news");
});

/** Opens the calendar and gives back today's side of it. */
async function calendar(page: Page) {
  await (await tasksPane(page)).getByRole("button", { name: "Calendar" }).click();
  await expect(page.getByRole("group", { name: "Days" })).toBeVisible();
  return page.getByRole("region", { name: new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) });
}

test("Orbit: the calendar takes reminders and jobs, on any day and in any time zone", async ({ page }) => {
  await page.goto("/app?open=hub");
  await calendar(page);
  await page.getByRole("button", { name: "Month after" }).click();
  const days = page.getByRole("group", { name: "Days" });
  const day = days.getByRole("button", { name: / 15, 1 thing$/ });
  await day.click();
  const form = page.getByRole("region", { name: / 15$/ });
  await form.getByLabel("What").fill("Pay rent");
  await form.getByLabel("How often").click();
  await page.getByRole("option", { name: "Every month" }).click();
  await form.getByLabel("Who does it").click();
  await page.getByRole("option", { name: "Remind me" }).click();
  await form.getByRole("button", { name: "Add", exact: true }).click();
  await expect(form).toContainText("Reminds you, every month on day 15");
  await expect(days.getByRole("button", { name: / 15, 2 things$/ })).toBeVisible();
  await page.getByLabel("Time zone").click();
  await page.getByRole("option", { name: /^Tokyo/ }).click();
  await page.goto("/app?open=hub");
  await calendar(page).catch(() => {}); // today's name can differ in Tokyo
  await expect(page.getByLabel("Time zone")).toContainText("Tokyo");
});

// A new chat starts fresh and is named after the first thing you say.
test("Orbit: a new chat keeps its own conversation, and Settings keeps Orbit's list", async ({ page }) => {
  await page.goto("/app?open=hub");
  await talkPane(page);
  const channels = page.getByRole("navigation", { name: "Orbit chats" }).locator("visible=true");
  await channels.getByRole("button", { name: "New chat" }).first().click();
  await expect(page.getByLabel("New chat", { exact: true })).toContainText("Fresh start");
  await page.getByLabel("Message Stjarna").fill("Book movers for Jan 10");
  await page.getByLabel("Message Stjarna").press("Enter");
  const log = page.getByRole("log", { name: "Messages" });
  await expect(log).toContainText("Book movers for Jan 10");
  await expect(channels.getByRole("button", { name: "Book movers for Jan 10", exact: true })).toHaveAttribute("aria-pressed", "true");
  await channels.getByRole("button", { name: "Main" }).click();
  await expect(log).not.toContainText("Book movers for Jan 10");
  await expect(page.getByLabel("Your brief")).toBeVisible();
  // Kept after a reload.
  await page.goto("/app?open=hub");
  await channels.getByRole("button", { name: "Book movers for Jan 10", exact: true }).click();
  await expect(page.getByRole("log", { name: "Messages" })).toContainText("Book movers for Jan 10");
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

test("Orbit: on a call you talk, it answers out loud, and goodbye hangs up", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await fakeCall(page, ["what is the moon", "badkey please", "goodbye"]);
  await connectMock(page);
  await page.goto("/app?open=hub");
  await page.getByRole("button", { name: "Call", exact: true }).click();
  await expect(page.getByRole("region", { name: "Call" })).toBeVisible();
  // Saying goodbye ends the call, and what was said is in the thread.
  await expect(page.getByRole("region", { name: "Call" })).toHaveCount(0, { timeout: 20_000 });
  const thread = page.getByRole("log", { name: "Messages" });
  await expect(thread.getByText("what is the moon", { exact: true })).toBeVisible();
  await expect(thread.getByRole("article", { name: "From Stjarna" }).filter({ hasText: "Echo from" })).toBeVisible();
  await expect(thread.getByText("goodbye", { exact: true })).toHaveCount(0);
  const spoken = (await page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken)).join(" ");
  expect(spoken).toContain("Echo from");
  // When the model can't answer, the call says why instead of going quiet.
  expect(spoken).toContain("rejected your key");
});

test("Orbit: a video call sends what the camera sees, and mute, camera and interrupt work", async ({ page }) => {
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
  await expect(page.getByRole("log", { name: "Messages" })).toContainText("what is this, slow");
});

// On phones the tabs also sit at the bottom, so switching doesn't need the menu.
test("a phone switches Chat, Cloud and Orbit from the bottom", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phones only");
  await page.goto("/app");
  const tabs = page.getByRole("navigation", { name: "Tabs" });
  const tab = (name: string) => tabs.getByRole("button", { name, exact: true });
  await expect(tabs.getByRole("button")).toHaveText(["Chat", "Cloud", "Orbit"]);
  await expect(tab("Chat")).toHaveAttribute("aria-current", "page");
  await tab("Orbit").click({ timeout: 8000 });
  await expect(page.getByRole("heading", { level: 1, name: "Stjarna Orbit" })).toBeVisible();
  await expect(tab("Orbit")).toHaveAttribute("aria-current", "page");
  await tab("Cloud").click({ timeout: 8000 });
  await expect(page.getByRole("heading", { name: "What are we getting done?" })).toBeVisible();
  await tab("Chat").click({ timeout: 8000 });
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
  for (const open of ["code", "library"]) {
    await test.step(open, async () => {
      await page.goto(`/app?open=${open}`);
      await expect(tab("Chat")).toHaveAttribute("aria-current", "page");
      await tab("Orbit").click({ timeout: 8000 });
      await expect(page.getByRole("heading", { level: 1, name: "Stjarna Orbit" })).toBeVisible();
    });
  }
});

test("wide screens keep the tabs in the sidebar only", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "wide screens only");
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Tabs" })).toBeHidden();
});
