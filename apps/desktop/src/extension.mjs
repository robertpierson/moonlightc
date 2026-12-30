// Chrome can't update an extension loaded from a folder, so this app does: it keeps the folder current.
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { copyExtension } from "./extension-core.mjs";
import { startExtensionLink } from "./extension-link.mjs";
import * as health from "./health.mjs";
import { homeFolder } from "./home-folder.mjs";

export const extensionFolder = () => homeFolder(app.getPath("home"), "Extension");

let link;
/** Listens for the extension. Its key goes into the folder Chrome loaded it from, so only that extension can join. */
export async function linkExtension(onChange) {
  link ??= await startExtensionLink({ onChange });
  shareKey();
}
export const extensionLink = () => link;
function shareKey() {
  if (!link || !fs.existsSync(extensionFolder())) return;
  try {
    fs.writeFileSync(path.join(extensionFolder(), "link.json"), JSON.stringify({ port: link.port, key: link.key }), { mode: 0o600 });
  } catch (err) {
    health.log(`couldn't link the Chrome extension: ${err?.message ?? err}`);
  }
}

/** Updates the folder if the person set it up (create: they just asked for it). */
export function syncExtension(create = false) {
  const to = extensionFolder();
  const from = app.isPackaged ? path.join(process.resourcesPath, "extension") : path.join(app.getAppPath(), "..", "extension", "dist");
  if (!create && !fs.existsSync(to)) return;
  try {
    fs.mkdirSync(to, { recursive: true });
    if (copyExtension(from, to)) health.log("updated the Chrome extension's folder");
    shareKey();
  } catch (err) {
    health.log(`couldn't update the Chrome extension's folder: ${err?.message ?? err}`);
  }
}
