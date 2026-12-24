// Chrome can't update an extension loaded from a folder, so this app does: it keeps the folder current.
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { copyExtension } from "./extension-core.mjs";
import * as health from "./health.mjs";

export const extensionFolder = () => path.join(app.getPath("home"), "MoonlightC Extension");

/** Updates the folder if the person set it up (create: they just asked for it). */
export function syncExtension(create = false) {
  const to = extensionFolder();
  const from = app.isPackaged ? path.join(process.resourcesPath, "extension") : path.join(app.getAppPath(), "..", "extension", "dist");
  if (!create && !fs.existsSync(to)) return;
  try {
    fs.mkdirSync(to, { recursive: true });
    if (copyExtension(from, to)) health.log("updated the Chrome extension's folder");
  } catch (err) {
    health.log(`couldn't update the Chrome extension's folder: ${err?.message ?? err}`);
  }
}
