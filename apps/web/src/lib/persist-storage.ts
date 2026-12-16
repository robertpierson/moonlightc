/**
 * Ask the browser not to clear MoonlightC's saved chats and projects when the
 * device runs low on space. Only for the installed app: browsers grant it
 * quietly there, and a website asking could show a prompt nobody expects.
 */
export async function keepDataWhenInstalled(
  win: Pick<Window, "matchMedia"> & { navigator: { storage?: Pick<StorageManager, "persist" | "persisted"> } } = window,
): Promise<boolean> {
  const storage = win.navigator.storage;
  if (!storage?.persist || !storage.persisted) return false;
  const installed = win.matchMedia?.("(display-mode: standalone)").matches || win.matchMedia?.("(display-mode: window-controls-overlay)").matches;
  if (!installed) return false;
  try {
    return (await storage.persisted()) || (await storage.persist());
  } catch {
    return false;
  }
}
