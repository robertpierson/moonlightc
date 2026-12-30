import { autoCount, effectiveLevel, refusal, tabChanges } from "./agent-level";
import { BROWSER_TOOLS, callExtension } from "./browser-ext";

/** One tab step under the person's permission level: the extension applies it (Bypass only after its own yes), Plan
 * first is refused here too, and steps Auto blocked are counted so it pauses after repeated blocks. */
export async function tabStep(name: string, args: Record<string, unknown> | undefined): Promise<unknown> {
  const method = BROWSER_TOOLS[name];
  if (!method) return { error: "That tool isn't available." };
  const level = effectiveLevel();
  const changes = tabChanges(name);
  if (level === "plan" && changes) return refusal("deny", "plan");
  const result = await callExtension(method, { ...args, level }).catch((e: Error) => ({ error: e.message }));
  if (level === "auto" && changes) autoCount.note(!!(result as { blocked?: boolean } | undefined)?.blocked);
  return result;
}
