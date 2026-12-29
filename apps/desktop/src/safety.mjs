const RISKY_KEYS = /^(delete|shift\+delete)$/i;
const RISKY_TEXT = /\b(rm\s+-rf|del\s+\/|format\s+[a-z]:|rmdir\s+\/s|shutdown|Remove-Item)\b/i;
const INSTALL_TEXT = /\b(winget|choco|scoop|msiexec)\b|\b(npm|pnpm|yarn)\s+(i|add|install)\b|\bpip3?\s+install\b|\b(apt(-get)?|brew)\s+install\b/i;
const APP_KEYS = /^(win|super|meta|cmd|command)(\+r)?$|^(cmd|command)\+space$/i;

/** Second line of defense for computer use; the model must also flag destructive steps itself. */
export function looksDestructive(a) {
  if (a.destructive) return true;
  if (a.action === "key" && RISKY_KEYS.test(a.keys ?? "")) return true;
  if (a.action === "type" && RISKY_TEXT.test(a.text ?? "")) return true;
  return false;
}

// Permission levels (the same table as the web app's lib/agent-level.ts). The person picks one; nothing on the screen
// or from the model can raise it, and Bypass counts only after this app's own window allowed it.
export const LEVELS = ["ask", "risky", "plan", "auto", "safe", "bypass"];
export const RISKS = ["money", "delete", "install", "secret", "send", "app"];
const AUTO_BLOCKS = ["money", "delete", "install", "secret"];
export const RISK_WORDS = { money: "buy or pay", delete: "delete", install: "install", secret: "type a password", send: "send or submit", app: "open an app or run a command" };

/** What kind of risky step this is, from what the model declared and what the step itself shows. */
export function riskOf(a) {
  const label = RISKS.includes(a.risk) ? a.risk : undefined;
  const seen = seenRisk(a);
  // The model's own label can only make a step riskier, never talk down what the step itself shows.
  return seen && (seen !== "app" || !label) ? seen : label;
}
function seenRisk(a) {
  const keys = String(a.keys ?? "").replace(/\s/g, "");
  if (a.action === "key" && RISKY_KEYS.test(keys)) return "delete";
  if (a.action === "key" && APP_KEYS.test(keys)) return "app";
  if (a.action === "type" && RISKY_TEXT.test(a.text ?? "")) return "delete";
  if (a.action === "type" && INSTALL_TEXT.test(a.text ?? "")) return "install";
  if (a.destructive) return "delete";
  return undefined;
}

export const changes = (a) => !["screenshot", "wait", "scroll", "move"].includes(a.action);

/** The level a step runs under: an unknown level is the default, and Bypass needs this PC's own yes. */
export function levelFor(asked, bypassOk) {
  const level = LEVELS.includes(asked) ? asked : "risky";
  return level === "bypass" && !bypassOk ? "risky" : level;
}

/** run, ask (the person decides here), deny (the level doesn't allow it) or block (Auto refused it). */
export function decide(level, a) {
  if (!changes(a)) return "run";
  const risk = riskOf(a);
  if (level === "plan") return "deny";
  if (level === "ask") return "ask";
  if (level === "auto") return risk && AUTO_BLOCKS.includes(risk) ? "block" : "run";
  if (level === "safe") return risk ? "deny" : "run";
  if (level === "bypass") return "run";
  return risk ? "ask" : "run";
}
