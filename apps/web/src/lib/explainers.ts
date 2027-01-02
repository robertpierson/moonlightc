// What each of the three tabs is for, in a line, for people who haven't used Stjarna before (issue #192).
// Shown on the tabs themselves when you point at them, and once at the top of each tab on your first visit.

export type Place = "chat" | "cowork" | "hub";

export const EXPLAINERS: Record<Place, { name: string; line: string; points: string[] }> = {
  chat: {
    name: "Chat",
    line: "Talk with any AI you connect. Ask questions, write, study and code.",
    points: ["Switch the AI under the message box, and the chat carries on with the new one.", "Code and your folders open from the menu in the message box."],
  },
  cowork: {
    name: "Cloud",
    line: "Hand off a whole job. Say how it should end up, and the AI makes a plan, does each step and shows you every one.",
    points: ["It can use the folders, browser tabs and screen you share with it.", "You choose how much it may do without asking, from every step to only risky ones."],
  },
  hub: {
    name: "Orbit",
    line: "Your assistant that remembers. It keeps your tasks, email and calendar together and works on jobs in the background.",
    points: ["Text it like a person: remind me to call the dentist tomorrow at 10.", "Email and Calendar fill in once you connect them."],
  },
};

/** How the three fit together, the same line under every intro. */
export const HOW_THEY_FIT = "Chat to talk it through, Cloud to hand off a job, Orbit to keep track of it all.";

/** The tooltip on a tab: what it's for and its shortcut. */
export const tabHint = (place: Place, key: string) => `${EXPLAINERS[place].name}: ${EXPLAINERS[place].line} (Ctrl+${key})`;
