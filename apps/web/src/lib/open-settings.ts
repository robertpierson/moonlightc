import type { SettingsSection } from "@/components/settings/settings";

/** Opens Settings at a section from anywhere in the app, so a hint can say "Open it" instead of "go to Settings > …". */
export const OPEN_SETTINGS_EVENT = "moonc:open-settings";

export function openSettingsAt(section: SettingsSection) {
  window.dispatchEvent(new CustomEvent<SettingsSection>(OPEN_SETTINGS_EVENT, { detail: section }));
}
