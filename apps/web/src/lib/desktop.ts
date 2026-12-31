// The desktop app exposes this bridge (apps/desktop/src/preload.cjs). On the website it doesn't exist,
// so every desktop-only feature checks `desktop()` and stays hidden.

export type ClearBlur = "off" | "light" | "strong";
export interface Hardware {
  cpu: string;
  cores: number;
  ramGB: number;
  gpus: { model: string; vramGB: number }[];
  freeDiskGB: number;
  os: string;
  arch: string;
}

export interface OllamaStatus {
  installed: boolean;
  running: boolean;
  version?: string;
}

export interface EngineStatus {
  installed: boolean;
  /** Busy with a reply (newer apps). */
  writing?: boolean;
  version?: string;
  backend?: "cuda" | "vulkan" | "cpu" | "metal";
  running: boolean;
  model?: string;
  port: number;
}
export interface EngineModel {
  id: string;
  name: string;
  size: number;
  source: "moonlightc" | "ollama";
}
/** How a model would run here: all on the graphics card, split with system memory, or on the processor. */
export interface EngineFit {
  where: "gpu" | "split" | "cpu";
  fits: boolean;
  vramGB: number;
  ramGB: number;
}

export interface TerminalInfo {
  id: string;
  title: string;
}

export interface CliTool {
  id: "claude" | "codex" | "gemini" | "aider";
  name: string;
  installed: boolean;
  installCommand: string;
}

export interface AiProject {
  kind: "claude" | "codex" | "gemini" | "cursor" | "git" | "ollama";
  name: string;
  path: string;
  lastActivity: number;
  detail?: string;
  resume?: string; // command to resume in a terminal
}

export interface ComputerAction {
  action: "screenshot" | "click" | "double_click" | "right_click" | "move" | "type" | "key" | "scroll" | "wait";
  x?: number;
  y?: number;
  text?: string;
  keys?: string;
  amount?: number;
  ms?: number;
  destructive?: boolean;
  /** What kind of risky step this is, if any (the model says; the app also checks the step itself). */
  risk?: "money" | "delete" | "install" | "secret" | "send" | "app";
  reason?: string;
  /** The person's permission level (lib/agent-level.ts); the app applies it, and Bypass needs its own yes. */
  level?: string;
}

export type ComputerState = { active: false } | { active: true; task: string; startedAt: number; endsAt: number };

export type Places = { on: boolean; list: { kind: "ip" | "country"; value: string; label: string }[]; blocked: { ip: string; country: string; city: string; at: string; verified: boolean }[] };

export type RepoStatus = { root: string; branch: string; files: { path: string; state: "new" | "changed" | "deleted"; added: number; removed: number }[] };

export interface MooncBridge {
  platform: NodeJS.Platform;
  arch: string;
  version: string;
  hardware(): Promise<Hardware>;
  engine: {
    status(): Promise<EngineStatus>;
    install(onProgress: (pct: number, stage: string) => void): Promise<EngineStatus>;
    models(): Promise<EngineModel[]>;
    ensure(id: string): Promise<EngineStatus>;
    stop(): Promise<void>;
    fit(sizeBytes: number): Promise<EngineFit>;
    size(name: string): Promise<{ name: string; size: number }>;
    download(name: string, onProgress: (p: { name: string; got: number; total: number }) => void): Promise<{ name: string; id: string }>;
    cancel(name: string): Promise<void>;
    remove(id: string): Promise<void>;
  };
  ollama: {
    status(): Promise<OllamaStatus>;
    install(onProgress: (pct: number, stage: string) => void): Promise<void>;
    start(): Promise<void>;
    stop(): Promise<void>;
  };
  terminals: {
    tools(): Promise<CliTool[]>;
    create(opts: { command?: string; cwd?: string; cols: number; rows: number }): Promise<TerminalInfo>;
    write(id: string, data: string): void;
    resize(id: string, cols: number, rows: number): void;
    kill(id: string): void;
    onData(id: string, cb: (data: string) => void): () => void;
    onExit(id: string, cb: (code: number) => void): () => void;
  };
  projects: {
    folders(): Promise<string[]>;
    addFolder(): Promise<string[]>;
    /** Approve the standard Claude Code, Codex, Gemini, Cursor and Ollama folders that exist on this computer. */
    addKnown(): Promise<string[]>;
    removeFolder(path: string): Promise<string[]>;
    scan(): Promise<AiProject[]>;
  };
  secrets: {
    get(key: string): Promise<string | null>;
    set(key: string, value: string | null): Promise<void>;
  };
  /** A second window or Quick ask. The main window does the once-only work (reminders, automations, remote control). */
  extra?: boolean;
  /** Opens another Stjarna window, on that chat if one is named (PC app 0.7.0 and newer). */
  newWindow?(chatId?: string): Promise<void>;
  /** The small panel from the tray icon. */
  mini: {
    open(view?: string): Promise<void>;
    quickAsk(): Promise<void>;
    hide(): Promise<void>;
    quit(): Promise<void>;
  };
  settings: {
    get(): Promise<{ openAtLogin: boolean; keepRunning: boolean; stayAwake?: boolean; clearBlur?: ClearBlur }>;
    setStayAwake(on: boolean): Promise<boolean>;
    setKeepRunning(on: boolean): Promise<boolean>;
    /** The desktop shows through this window (Windows app 0.6.99 and newer). Changing it swaps in a new window, so this page closes. False when you chose to keep what's running. */
    clearWindow?: boolean;
    setClearWindow?(on: boolean): Promise<boolean>;
    /** How strongly Windows blurs what's behind a Clear window (0.7.1 and newer). False when this PC can't blur. */
    setClearBlur?(blur: ClearBlur): Promise<boolean>;
    setOpenAtLogin(on: boolean): Promise<void>;
    keepAwake(on: boolean): Promise<void>;
    setupWake(): Promise<{ ok: boolean; error?: string }>;
    setupAutoSignIn(): Promise<{ ok: boolean; error?: string }>;
    setPinHelper(on: boolean): Promise<{ ok: boolean; error?: string }>;
    adminStatus(): Promise<{ admin: boolean }>;
    setupStatus(): Promise<{ away: boolean; autoSignIn: boolean; pinHelper: boolean }>;
    wallpaper(): Promise<{ type: string; data: string } | null>;
    setAdmin(on: boolean): Promise<{ ok: boolean; error?: string }>;
  };
  device: { info(): Promise<{ id: string; name: string; os: string; version: string; mac?: string }> };
  clipboard: { readKey(): Promise<string | null>; readText(): Promise<string> };
  /** A real folder per Code project (~/Stjarna Projects), so Claude Code works on the project itself. Older apps lack it. */
  code?: {
    prepare(id: string, name: string, files: Record<string, string>): Promise<string>;
    collect(id: string, name: string): Promise<{ files: Record<string, string>; skipped: string[] }>;
  };
  /** The app's own updater. Missing in older PC apps. */
  update?: {
    status(): Promise<DesktopUpdate>;
    check(): Promise<DesktopUpdate>;
    install(): Promise<boolean>;
    onStatus(cb: (s: DesktopUpdate) => void): () => void;
  };
  /** Opens the folder Chrome loads the extension from; this app keeps it up to date. Missing in older PC apps. */
  extension?: { open(): Promise<string> };
  claude: {
    /** browser: this app can hand Claude Code the Chrome extension's tools (missing in older PC apps). */
    status(): Promise<{ installed: boolean; version?: string; browser?: boolean }>;
    /** Opens Claude's sign-in page in the browser; true once signed in. Missing in older PC apps. */
    signIn?(): Promise<boolean>;
    /** Your Claude plan's limits, used percent (0-100) per window. null when it can't tell. Missing in older PC apps. */
    limits?(): Promise<ClaudeLimits | null>;
    run(id: string, prompt: string, sessionId?: string, model?: string, effort?: string, permission?: string, project?: { id: string; name: string; template: string }, browser?: boolean, folder?: string): Promise<boolean>;
    /** Claude Code wants to use the shared browser tab: answer with toolResult. Missing in older PC apps. */
    onTool?(cb: (id: string, callId: string, name: string, args: Record<string, unknown>) => void): () => void;
    toolResult?(callId: string, result: unknown): Promise<void>;
    stop(id: string): Promise<boolean>;
    onEvent(cb: (id: string, line: string) => void): () => void;
  };
  /** `moonlightc` in a terminal asks the app (lib/cli-host.ts). Missing in older PC apps. */
  cli?: {
    onAsk(cb: (id: string, kind: "ask" | "models", payload: never) => void): () => void;
    onStop(cb: (id: string) => void): () => void;
    reply(id: string, chunk: Record<string, unknown>): Promise<void>;
  };
  /** API keys already set up on this computer (standard environment variables). */
  keys: { scan(): Promise<{ provider: string; source: string; value: string; masked: string }[]> };
  /** Remote control of this PC from your other devices (every call is checked against what the person allowed). */
  /** PC storage (desktop/src/storage.mjs). Paths are "/"-separated and relative to the storage folder. */
  storage?: {
    /** viewOnly is missing in older PC apps. */
    settings(): Promise<{ on: boolean; maxGB: number; viewOnly?: boolean; dir: string; used: number; free: number }>;
    setSettings(next: { on: boolean; maxGB: number; viewOnly?: boolean }): Promise<{ on: boolean; maxGB: number; viewOnly?: boolean; dir: string; used: number; free: number }>;
    openFolder(): Promise<string>;
    list(clientId: string, rel: string): Promise<StorageListing>;
    mkdir(clientId: string, rel: string, name: string): Promise<{ ok: true }>;
    remove(clientId: string, rel: string): Promise<{ ok: true }>;
    rename(clientId: string, rel: string, name: string): Promise<{ ok: true }>;
    begin(clientId: string, rel: string, name: string, size: number): Promise<{ id: string }>;
    write(clientId: string, id: string, offset: number, data: Uint8Array): Promise<{ got: number }>;
    finish(clientId: string, id: string): Promise<{ name: string }>;
    cancel(clientId: string, id: string): Promise<{ ok: true }>;
    stat(clientId: string, rel: string): Promise<{ name: string; size: number }>;
    read(clientId: string, rel: string, offset: number, length: number): Promise<Uint8Array>;
  };
  remote: {
    connect(client: { id: string; name: string }, tiers: string[], where?: unknown, account?: { level: number; uid: string }): Promise<{ allowed: boolean; tiers?: string[]; reason?: string }>;
    places(): Promise<Places>;
    setPlaces(p: Places): Promise<Places>;
    trusted(): Promise<boolean>;
    allowStream(clientId: string): Promise<boolean>;
    setTrusted(on: boolean): Promise<boolean>;
    end(clientId?: string, reason?: string): Promise<void>;
    allowed(clientId: string, tier: string): Promise<boolean>;
    frame(clientId: string): Promise<{ image: string; width: number; height: number }>;
    input(clientId: string, a: { action: string; x?: number; y?: number; text?: string; keys?: string; amount?: number }): Promise<{ ok: true }>;
    list(clientId: string, dir?: string): Promise<{ path: string; parent: string | null; entries: { name: string; dir: boolean; size?: number }[] }>;
    read(clientId: string, path: string): Promise<{ name: string; data: string }>;
    write(clientId: string, dir: string, name: string, data: string): Promise<{ saved: string }>;
    exec(clientId: string, command: string, cwd?: string): Promise<{ exitCode: number; stdout: string; stderr: string; timedOut: boolean }>;
    state(): Promise<RemoteSession[]>;
    grants(): Promise<{ clientId: string; name: string; tiers: string[]; at: string }[]>;
    revoke(clientId: string): Promise<{ clientId: string; name: string; tiers: string[]; at: string }[]>;
    audit(): Promise<{ at: string; action: string; name?: string; clientId?: string; [k: string]: unknown }[]>;
    onState(cb: (s: RemoteSession[]) => void): () => void;
    power(clientId: string, what: "lock" | "sleep" | "restart" | "shutdown"): Promise<{ ok: true }>;
    status(): Promise<{ locked: boolean }>;
    note(clientId: string, text: string): Promise<boolean>;
    clipboardGet(clientId: string): Promise<{ text: string }>;
    clipboardSet(clientId: string, text: string): Promise<{ ok: true }>;
    openUrl(clientId: string, url: string): Promise<{ ok: true }>;
  };
  computer: {
    /** Native "Let the AI control this PC?" dialog. Resolves true if allowed. */
    start(task: string, level?: string): Promise<boolean>;
    /** Bypass is allowed on this PC (its own window said yes). Missing before 0.6.96. */
    bypass?(): Promise<boolean>;
    /** Shows this PC's own "Turn on Bypass?" window. */
    allowBypass?(): Promise<boolean>;
    bypassOff?(): Promise<boolean>;
    stop(): Promise<void>;
    act(a: ComputerAction): Promise<{ image: string; width: number; height: number } | { stopped: true; note: string } | { denied: true; blocked?: boolean; note: string }>;
    status(): Promise<ComputerState>;
    audit(): Promise<{ at: string; session: string | null; action: string; [k: string]: unknown }[]>;
    onState(cb: (s: ComputerState) => void): () => void;
  };
  mcp: {
    /** Native "Allow this program?" dialog. Returns true if the user allowed it. */
    approve(command: string, args: string[]): Promise<boolean>;
  };
  /** Chat exports from ChatGPT or Claude found in Downloads, Desktop and Documents. */
  exports?: { find(): Promise<{ id: string; name: string }[]>; read(id: string): Promise<Uint8Array<ArrayBuffer> | null> };
  files: {
    /** Pick a folder and write the project there (in a new subfolder). Returns the folder, or null if cancelled. */
    saveProject(name: string, files: Record<string, string>): Promise<string | null>;
    grants(): Promise<string[]>;
    grant(): Promise<string[]>;
    revoke(folder: string): Promise<string[]>;
    audit(): Promise<{ at: string; action: string; path: string }[]>;
  };
  /** Changes in a folder you picked (desktop/src/repo.mjs). Missing in older PC apps. */
  repo?: {
    /** Asks the person, in a Windows dialog, whether they trust the project. Nothing runs in the folder before that. */
    trust(folder: string): Promise<boolean>;
    /** null when it isn't a git project. */
    status(folder: string): Promise<RepoStatus | null>;
    diff(folder: string, file: string): Promise<string>;
    /** Returns the new commit's short id. */
    commit(folder: string, files: string[], message: string): Promise<string>;
    putAside(folder: string, files: string[]): Promise<void>;
    bringBack(folder: string): Promise<void>;
  };
  notify(title: string, body: string): Promise<void>;
  /** moonlightc:// links opened on this computer (for example, returning from a sign-in in the browser). */
  onDeepLink(cb: (url: string) => void): () => void;
  openExternal(url: string): Promise<void>;
  openPath(path: string, app?: "vscode" | "cursor"): Promise<void>;
}

declare global {
  interface Window {
    moonc?: MooncBridge;
  }
}

export type RemoteSession = { clientId: string; name: string; tiers: string[]; startedAt: number };

export const desktop = (): MooncBridge | undefined => (typeof window === "undefined" ? undefined : window.moonc);

export type StorageListing = { path: string; entries: { name: string; dir: boolean; size?: number; at: number }[]; used: number; max: number; free: number };

type LimitWindow = { used: number; resetsAt?: string };
export type ClaudeLimits = { fiveHour?: LimitWindow; week?: LimitWindow; weekOpus?: LimitWindow; weekSonnet?: LimitWindow };
export type DesktopUpdate = { status: "idle" | "checking" | "downloading" | "ready" | "error"; version?: string; latest?: string; error?: string; notes?: string };
