import type { LessonStep } from "./lesson";

// Step times come from scripts/demo/lessons.mjs (steps.json for each lesson).
export const LESSONS: { id: string; title: string; intro: string; steps: LessonStep[] }[] = [
  {
    id: "connect",
    title: "Connect your first model",
    intro: "One key is all you need. It takes about a minute.",
    steps: [
      { t: 0, title: "Open Models and keys", body: "Click Connect a model. Later you find it in Settings, then Models and keys." },
      { t: 2.24, title: "Pick your AI company", body: "Anthropic, OpenAI, Google and more. This film uses a test server, so it picks Custom." },
      { t: 4.82, title: "Paste your key and check it", body: "Stjarna makes a real test call and lists every model the key unlocks." },
      { t: 8.75, title: "Ask anything", body: "Type a message and press Enter." },
    ],
  },
  {
    id: "switch",
    title: "Switch models mid-chat",
    intro: "Start with one model and ask the next question with another.",
    steps: [
      { t: 0, title: "Open the model menu", body: "Click the model's name under the message box." },
      { t: 2.16, title: "Pick another model", body: "Every model your keys unlock is in the list." },
      { t: 2.98, title: "Keep talking", body: "The new model picks up the same conversation." },
    ],
  },
  {
    id: "effort",
    title: "Choose how hard it thinks",
    intro: "One bar for every model, from Very low to Max.",
    steps: [
      { t: 0, title: "Open Effort", body: "Click Effort under the message box." },
      { t: 1.75, title: "Slide it", body: "Very low answers right away. Ultra drafts, checks its own work, then answers." },
      { t: 5.87, title: "Ask", body: "The level stays until you change it. Back to auto lets the model decide." },
    ],
  },
  {
    id: "orbit",
    title: "Hand a job to Orbit",
    intro: "Text it what you need, or put it on the calendar.",
    steps: [
      { t: 0, title: "Tell it what you need", body: "Open the Orbit tab and type. The best of your models takes the job." },
      { t: 6.23, title: "Open the calendar", body: "Your reminders, jobs and morning brief, day by day." },
      { t: 7.82, title: "Make it repeat", body: "Pick how often. Orbit does it while Stjarna is open, or as soon as you open it." },
    ],
  },
  {
    id: "projects",
    title: "Keep chats together in folders",
    intro: "A folder gives every chat inside it the same instructions and files.",
    steps: [
      { t: 0, title: "Make a folder", body: "Click the arrow next to New, then New folder." },
      { t: 3.18, title: "Write its instructions", body: "Open the folder settings, then Edit project. Every chat inside follows them." },
      { t: 8.78, title: "Start a chat inside it", body: "Click New chat in this project. Answers follow its instructions." },
    ],
  },
  {
    id: "code",
    title: "Build an app in Code",
    intro: "Describe an app and try it a few seconds later.",
    steps: [
      { t: 0, title: "Start a code project", body: "Click the arrow next to New, then New code project." },
      { t: 3.26, title: "Describe what you want", body: "The AI writes the files for you." },
      { t: 7.37, title: "Try it", body: "Open Preview: the app runs right there, ready to use." },
    ],
  },
  {
    id: "private",
    title: "Chat privately",
    intro: "Private chats are never saved anywhere.",
    steps: [
      { t: 0, title: "Start a private chat", body: "Click the arrow next to New, then New private chat." },
      { t: 2.9, title: "Chat as usual", body: "Every model works the same way." },
      { t: 7.9, title: "Close it and it's gone", body: "Start a new chat: the private one doesn't appear in your history." },
    ],
  },
  {
    id: "memory",
    title: "Let it remember you",
    intro: "Memory is off until you turn it on, and you can see every fact.",
    steps: [
      { t: 0, title: "Turn memory on", body: "Settings, then Memory, then Let the AI remember things. Click Save changes." },
      { t: 4.64, title: "Add a fact", body: "Or let the AI save facts as you chat. Every model uses them." },
      { t: 8.7, title: "Delete anything", body: "Edit or delete any fact whenever you like." },
    ],
  },
  {
    id: "theme",
    title: "Make it yours",
    intro: "Pastel themes, each with a light and a dark side.",
    steps: [
      { t: 0, title: "Open Appearance", body: "Settings, then Appearance." },
      { t: 2.98, title: "Try a theme", body: "Click one to preview it. Click Save changes to keep it." },
      { t: 7.27, title: "Or follow your device", body: "Pick Device and it turns light or dark by itself. Click Save changes." },
    ],
  },
];
