// Pictures of the real app, imported so their addresses carry a fingerprint of the file: a re-filmed picture can
// never be served from an old cached copy. Made by scripts/demo/lessons.mjs and encode.mjs.
import type { StaticImageData } from "next/image";
import shot_chat from "../../../public/shots/chat.webp";
import shot_code from "../../../public/shots/code.webp";
import shot_calendar from "../../../public/shots/calendar.webp";
import shot_effort from "../../../public/shots/effort.webp";
import shot_folder from "../../../public/shots/folder.webp";
import shot_import from "../../../public/shots/import.webp";
import shot_orbit from "../../../public/shots/orbit.webp";
import shot_local from "../../../public/shots/local.webp";
import shot_memory from "../../../public/shots/memory.webp";
import shot_models from "../../../public/shots/models.webp";
import shot_plugins from "../../../public/shots/plugins.webp";
import shot_private from "../../../public/shots/private.webp";
import shot_projects from "../../../public/shots/projects.webp";
import shot_theme from "../../../public/shots/theme.webp";

/** Screenshots of the app's screens. */
export const SHOTS: Record<string, StaticImageData> = { chat: shot_chat, calendar: shot_calendar, effort: shot_effort, folder: shot_folder, import: shot_import, local: shot_local, orbit: shot_orbit, code: shot_code, memory: shot_memory, models: shot_models, plugins: shot_plugins, private: shot_private, projects: shot_projects, theme: shot_theme };
