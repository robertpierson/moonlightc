/** True for a message part that is a step the AI took (a tool call) rather than text or thinking. */
export function isStep(p: { type: string }) {
  return p.type === "dynamic-tool" || p.type.startsWith("tool-");
}

/**
 * Group runs of two or more steps so they show as one numbered list, like a checklist the AI works through.
 * Step boundaries (which show nothing) don't break a run. A single step, text and thinking stay as they are.
 * Each item keeps its index in the original parts so keys stay stable while a reply streams.
 */
export function groupSteps<P extends { type: string }>(parts: P[]) {
  const groups: { steps: boolean; items: [P, number][] }[] = [];
  parts.forEach((p, i) => {
    if (p.type === "step-start") return;
    const last = groups[groups.length - 1];
    if (isStep(p) && last && last.items.every(([q]) => isStep(q))) last.items.push([p, i]);
    else groups.push({ steps: false, items: [[p, i]] });
  });
  for (const g of groups) g.steps = g.items.length > 1 && g.items.every(([q]) => isStep(q));
  return groups;
}

/** A line Claude Code (or the home PC) adds for something it did, like "*Ran* `npm test`". */
const STEP = /^\*([^*\n]+)\*(?: `([^`\n]*)`)?$/;

/** Splits a reply into its words and the steps it took, so the steps can sit in one quiet line. */
export function takeSteps(reply: string): { text: string; steps: string[] } {
  const steps: string[] = [];
  let code = false;
  const text = reply
    .split("\n")
    .filter((line) => {
      if (/^\s*```/.test(line)) code = !code;
      const m = code ? null : STEP.exec(line.trim());
      if (m) steps.push(m[2] ? `${m[1]} ${m[2]}` : m[1]);
      return !m;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, steps };
}
