// The only bridge between the app's pages and the computer. Pages get these functions and nothing else.
const { contextBridge, ipcRenderer } = require("electron");

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);
const listen = (channel, filterId, cb) => {
  const fn = (_e, id, payload) => id === filterId && cb(payload);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

// The Chrome extension marks Stjarna's page in Chrome and answers its messages (apps/extension/bridge.js). Here the app
// does the same for the extension in the Chrome on this PC, so the page can't tell the difference.
const markExtension = (v) => {
  const root = document.documentElement;
  if (!root) return addEventListener("DOMContentLoaded", () => markExtension(v), { once: true });
  if (v) root.dataset.mooncExtension = v;
  else delete root.dataset.mooncExtension;
};
ipcRenderer.on("extension:version", (_e, v) => markExtension(v));
invoke("extension:version").then(markExtension, () => {});
addEventListener("message", (e) => {
  if (e.source !== window || e.data?.source !== "moonc-app" || typeof e.data.id !== "string") return;
  const { id, method, params } = e.data;
  invoke("extension:call", method, params).then(
    (result) => window.postMessage({ source: "moonc-ext", id, result }, location.origin),
    // Electron puts its own words in front of the message.
    (err) => window.postMessage({ source: "moonc-ext", id, error: String(err?.message ?? err).replace(/^Error invoking remote method '[^']*': (Error: )?/, "") }, location.origin),
  );
});

contextBridge.exposeInMainWorld("moonc", {
  platform: process.platform,
  arch: process.arch,
  version: ipcRenderer.sendSync("version"),
  // A second window or Quick ask: the main window does the once-only work (reminders, automations, remote control).
  extra: process.argv.includes("--moonc-extra"),
  newWindow: (chatId) => invoke("window:new", chatId),
  hardware: () => invoke("hardware"),
  ollama: {
    status: () => invoke("ollama:status"),
    install: async (onProgress) => {
      const fn = (_e, pct, stage) => onProgress(pct, stage);
      ipcRenderer.on("ollama:install-progress", fn);
      try {
        await invoke("ollama:install");
      } finally {
        ipcRenderer.removeListener("ollama:install-progress", fn);
      }
    },
    start: () => invoke("ollama:start"),
    stop: () => invoke("ollama:stop"),
  },
  engine: {
    status: () => invoke("engine:status"),
    install: async (onProgress) => {
      const fn = (_e, pct, stage) => onProgress(pct, stage);
      ipcRenderer.on("engine:install-progress", fn);
      try {
        return await invoke("engine:install");
      } finally {
        ipcRenderer.removeListener("engine:install-progress", fn);
      }
    },
    models: () => invoke("engine:models"),
    ensure: (id) => invoke("engine:ensure", id),
    stop: () => invoke("engine:stop"),
    fit: (size) => invoke("engine:fit", size),
    size: (name) => invoke("engine:size", name),
    download: async (name, onProgress) => {
      const fn = (_e, p) => p?.name && onProgress(p);
      ipcRenderer.on("engine:download-progress", fn);
      try {
        return await invoke("engine:download", name);
      } finally {
        ipcRenderer.removeListener("engine:download-progress", fn);
      }
    },
    cancel: (name) => invoke("engine:cancel", name),
    remove: (id) => invoke("engine:remove", id),
  },
  terminals: {
    tools: () => invoke("terminals:tools"),
    create: (opts) => invoke("terminals:create", opts),
    write: (id, data) => ipcRenderer.send("terminals:write", id, data),
    resize: (id, cols, rows) => ipcRenderer.send("terminals:resize", id, cols, rows),
    kill: (id) => ipcRenderer.send("terminals:kill", id),
    onData: (id, cb) => listen("terminals:data", id, cb),
    onExit: (id, cb) => listen("terminals:exit", id, cb),
  },
  projects: {
    folders: () => invoke("projects:folders"),
    addFolder: () => invoke("projects:add"),
    addKnown: () => invoke("projects:addKnown"),
    removeFolder: (p) => invoke("projects:remove", p),
    scan: () => invoke("projects:scan"),
  },
  secrets: {
    get: (key) => invoke("secrets:get", key),
    set: (key, value) => invoke("secrets:set", key, value),
  },
  settings: {
    get: () => invoke("settings:get"),
    setOpenAtLogin: (on) => invoke("settings:openAtLogin", on),
    keepAwake: (on) => invoke("settings:keepAwake", on),
    setStayAwake: (on) => invoke("settings:stayAwake", on),
    // Is this window see-through? Changing it swaps in a new window on the spot.
    clearWindow: process.argv.includes("--moonc-clear"),
    setClearWindow: process.platform === "win32" ? (on) => invoke("settings:clearWindow", on) : undefined,
    setClearBlur: (blur) => invoke("settings:clearBlur", blur),
    setKeepRunning: (on) => invoke("settings:keepRunning", on),
    setupWake: () => invoke("setup:wake"),
    setupAutoSignIn: () => invoke("setup:autoSignIn"),
    setPinHelper: (on) => invoke("setup:pinHelper", on),
    adminStatus: () => invoke("setup:adminStatus"),
    setupStatus: () => invoke("setup:status"),
    wallpaper: () => invoke("system:wallpaper"),
    setAdmin: (on) => invoke("setup:admin", on),
  },
  device: { info: () => invoke("device:info") },
  mini: {
    open: (view) => invoke("mini:open", view),
    quickAsk: () => invoke("mini:quickAsk"),
    hide: () => invoke("mini:hide"),
    quit: () => invoke("mini:quit"),
  },
  keys: { scan: () => invoke("keys:scan") },
  clipboard: { readKey: () => invoke("clipboard:key"), readText: () => invoke("clipboard:text") },
  code: {
    prepare: (id, name, files) => invoke("code:prepare", id, name, files),
    collect: (id, name) => invoke("code:collect", id, name),
  },
  update: {
    status: () => invoke("update:status"),
    check: () => invoke("update:check"),
    install: () => invoke("update:install"),
    onStatus: (cb) => {
      const f = (_e, s) => cb(s);
      ipcRenderer.on("update:status", f);
      return () => ipcRenderer.removeListener("update:status", f);
    },
  },
  extension: { open: () => invoke("extension:open") },
  claude: {
    status: () => invoke("claude:status"),
    signIn: () => invoke("claude:signIn"),
    limits: () => invoke("claude:limits"),
    run: (id, prompt, sessionId, model, effort, permission, project, browser, folder) => invoke("claude:run", id, prompt, sessionId, model, effort, permission, project, browser, folder),
    toolResult: (callId, result) => invoke("claude:toolResult", callId, result),
    onTool: (cb) => {
      const f = (_e, id, callId, name, args) => cb(id, callId, name, args);
      ipcRenderer.on("claude:tool", f);
      return () => ipcRenderer.removeListener("claude:tool", f);
    },
    stop: (id) => invoke("claude:stop", id),
    onEvent: (cb) => {
      const f = (_e, id, line) => cb(id, line);
      ipcRenderer.on("claude:event", f);
      return () => ipcRenderer.removeListener("claude:event", f);
    },
  },
  cli: {
    onAsk: (cb) => {
      const f = (_e, id, kind, payload) => cb(id, kind, payload);
      ipcRenderer.on("cli:ask", f);
      return () => ipcRenderer.removeListener("cli:ask", f);
    },
    onStop: (cb) => {
      const f = (_e, id) => cb(id);
      ipcRenderer.on("cli:stop", f);
      return () => ipcRenderer.removeListener("cli:stop", f);
    },
    reply: (id, chunk) => invoke("cli:reply", id, chunk),
  },
  storage: {
    settings: () => invoke("storage:settings"),
    setSettings: (next) => invoke("storage:setSettings", next),
    openFolder: () => invoke("storage:openFolder"),
    list: (clientId, rel) => invoke("storage:list", clientId, rel),
    mkdir: (clientId, rel, name) => invoke("storage:mkdir", clientId, rel, name),
    remove: (clientId, rel) => invoke("storage:remove", clientId, rel),
    rename: (clientId, rel, name) => invoke("storage:rename", clientId, rel, name),
    begin: (clientId, rel, name, size) => invoke("storage:begin", clientId, rel, name, size),
    write: (clientId, id, offset, data) => invoke("storage:write", clientId, id, offset, data),
    finish: (clientId, id) => invoke("storage:finish", clientId, id),
    cancel: (clientId, id) => invoke("storage:cancel", clientId, id),
    stat: (clientId, rel) => invoke("storage:stat", clientId, rel),
    read: (clientId, rel, offset, length) => invoke("storage:read", clientId, rel, offset, length),
  },
  remote: {
    connect: (client, tiers, where, account) => invoke("remote:connect", client, tiers, where, account),
    places: () => invoke("remote:places"),
    setPlaces: (p) => invoke("remote:setPlaces", p),
    trusted: () => invoke("remote:trusted"),
    setTrusted: (on) => invoke("remote:setTrusted", on),
    end: (clientId, reason) => invoke("remote:end", clientId, reason),
    allowed: (clientId, tier) => invoke("remote:allowed", clientId, tier),
    frame: (clientId) => invoke("remote:frame", clientId),
    allowStream: (clientId) => invoke("remote:allowStream", clientId),
    input: (clientId, a) => invoke("remote:input", clientId, a),
    list: (clientId, dir) => invoke("remote:list", clientId, dir),
    read: (clientId, p) => invoke("remote:read", clientId, p),
    write: (clientId, dir, name, data) => invoke("remote:write", clientId, dir, name, data),
    exec: (clientId, command, cwd) => invoke("remote:exec", clientId, command, cwd),
    state: () => invoke("remote:state"),
    grants: () => invoke("remote:grants"),
    revoke: (clientId) => invoke("remote:revoke", clientId),
    audit: () => invoke("remote:audit"),
    power: (clientId, what) => invoke("remote:power", clientId, what),
    status: () => invoke("remote:status"),
    note: (clientId, text) => invoke("remote:note", clientId, text),
    clipboardGet: (clientId) => invoke("remote:clipboardGet", clientId),
    clipboardSet: (clientId, text) => invoke("remote:clipboardSet", clientId, text),
    openUrl: (clientId, url) => invoke("remote:openUrl", clientId, url),
    onState: (cb) => {
      const fn = (_e, st) => cb(st);
      ipcRenderer.on("remote:state", fn);
      return () => ipcRenderer.removeListener("remote:state", fn);
    },
  },
  computer: {
    start: (task, level) => invoke("computer:start", task, level),
    /** Bypass works on this PC only after the person allowed it in the app's own window. */
    bypass: () => invoke("computer:bypass"),
    allowBypass: () => invoke("computer:allowBypass"),
    bypassOff: () => invoke("computer:bypassOff"),
    stop: () => invoke("computer:stop"),
    act: (a) => invoke("computer:act", a),
    status: () => invoke("computer:status"),
    audit: () => invoke("computer:audit"),
    onState: (cb) => {
      const fn = (_e, st) => cb(st);
      ipcRenderer.on("computer:state", fn);
      return () => ipcRenderer.removeListener("computer:state", fn);
    },
  },
  mcp: { approve: (command, args) => invoke("mcp:approve", command, args) },
  onDeepLink: (cb) => {
    const fn = (_e, url) => typeof url === "string" && url.startsWith("moonlightc://") && cb(url);
    ipcRenderer.on("deep-link", fn);
    return () => ipcRenderer.removeListener("deep-link", fn);
  },
  repo: {
    trust: (folder) => invoke("repo:trust", folder),
    status: (folder) => invoke("repo:status", folder),
    diff: (folder, file) => invoke("repo:diff", folder, file),
    commit: (folder, files, message) => invoke("repo:commit", folder, files, message),
    putAside: (folder, files) => invoke("repo:putAside", folder, files),
    bringBack: (folder) => invoke("repo:bringBack", folder),
  },
  exports: { find: () => invoke("exports:find"), read: (id) => invoke("exports:read", id) },
  files: {
    saveProject: (name, files) => invoke("files:saveProject", name, files),
    grants: () => invoke("files:grants"),
    grant: () => invoke("files:grant"),
    revoke: (folder) => invoke("files:revoke", folder),
    audit: () => invoke("files:audit"),
  },
  notify: (title, body) => invoke("notify", title, body),
  openExternal: (url) => invoke("open-external", url),
  openPath: (p, editor) => invoke("open-path", p, editor),
});
