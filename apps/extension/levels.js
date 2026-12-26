// Permission levels for the AI in your tabs (the same table as the web app's lib/agent-level.ts and the desktop
// app's safety.mjs). The person picks the level in MoonlightC; a web page can't reach this, and Bypass counts only
// after this extension's own window allowed it.
export const LEVELS = ["ask", "risky", "plan", "auto", "safe", "bypass"];
export const RISKS = ["money", "delete", "install", "secret", "send"];
const AUTO_BLOCKS = ["money", "delete", "install", "secret"];
export const RISK_WORDS = { money: "buy or pay", delete: "delete", install: "install", secret: "type a password", send: "send or submit" };

export function levelFor(asked, bypassOk) {
  const level = LEVELS.includes(asked) ? asked : "risky";
  return level === "bypass" && !bypassOk ? "risky" : level;
}

/** run, ask, deny or block, for a step that changes something (reading and scrolling always run). */
export function decide(level, risk) {
  if (level === "plan") return "deny";
  if (level === "ask") return "ask";
  if (level === "auto") return risk && AUTO_BLOCKS.includes(risk) ? "block" : "run";
  if (level === "safe") return risk ? "deny" : "run";
  if (level === "bypass") return "run";
  return risk ? "ask" : "run";
}

export function refusal(verdict, level, risk) {
  const what = RISK_WORDS[risk] ?? "do that";
  if (level === "plan") return { denied: true, message: "Plan first is on: don't act yet. Read the page, then write a short numbered plan for the person to approve." };
  if (verdict === "block") return { denied: true, blocked: true, message: `Auto blocked this step because it would ${what}. Find another way, or stop and say what's left for the person.` };
  return { denied: true, message: `This permission level doesn't allow a step that would ${what}. Say what's left for the person to do.` };
}
