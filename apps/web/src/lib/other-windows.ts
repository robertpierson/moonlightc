/** Runs when another window or tab changes this saved item, so a copy kept in memory never goes stale. */
export function onOtherWindow(key: string, changed: () => void) {
  if (typeof window !== "undefined") addEventListener("storage", (e) => e.key === key && changed());
}
