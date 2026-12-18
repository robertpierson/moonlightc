// `moonlightc`: chat with your MoonlightC models from any terminal. The PC app answers, with your own models and keys.
//   moonlightc                     start a conversation (type /help inside)
//   moonlightc "question"          one answer, then exit (also reads piped text: git diff | moonlightc "review this")
//   moonlightc -m sonnet "..."     pick a model by name
//   moonlightc --models            list your models
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

const appDir =
  process.platform === "win32"
    ? path.join(process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "MoonlightC")
    : process.platform === "darwin"
      ? path.join(os.homedir(), "Library", "Application Support", "MoonlightC")
      : path.join(process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"), "MoonlightC");
const FILE = process.env.MOONC_CLI_FILE || path.join(appDir, "cli.json");
const tty = process.stdout.isTTY;
const dim = (s) => (tty ? `\x1b[2m${s}\x1b[0m` : s);
const red = (s) => (tty ? `\x1b[31m${s}\x1b[0m` : s);

const HELP = `moonlightc: chat with your MoonlightC models from the terminal.

  moonlightc                   start a conversation
  moonlightc "question"        one answer, then exit (piped text is added: git diff | moonlightc "review this")
  moonlightc -m <name> ...     use a model by name (for example: sonnet, gpt, llama)
  moonlightc --models          list your models

In a conversation: /model <name>, /models, /new (forget the conversation), /exit. Ctrl+C stops an answer.
MoonlightC must be installed on this PC; it starts by itself if it isn't running.`;

let model;
let ask;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "-h" || a === "--help") (console.log(HELP), process.exit(0));
  else if (a === "-m" || a === "--model") model = args[++i];
  else if (a === "--models") ask = "--models";
  else ask = ask ? `${ask} ${a}` : a;
}

const conn = () => JSON.parse(fs.readFileSync(FILE, "utf8"));

/** Sends a request; calls onChunk for each line the app sends back. Resolves when it's done. */
async function call(kind, payload, onChunk, signal) {
  const { port, token } = conn();
  const r = await fetch(`http://127.0.0.1:${port}/${kind}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(payload), signal });
  if (!r.ok || !r.body) throw new Error(r.status === 403 ? "MoonlightC refused the request. Restart MoonlightC and try again." : `MoonlightC answered ${r.status}.`);
  const dec = new TextDecoder();
  let rest = "";
  for await (const part of r.body) {
    rest += dec.decode(part, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    for (const l of lines) if (l.trim()) onChunk(JSON.parse(l));
  }
}

/** The app's model list, starting MoonlightC (in the tray) if it isn't running. */
async function connect() {
  let started = false;
  for (let i = 0; i < 60; i++) {
    try {
      /** @type {any} */ let out;
      await call("models", {}, (c) => (out = c));
      if (out?.models) return out;
      if (out?.error && i > 20) throw new Error(out.error);
    } catch (e) {
      if (!started && process.versions.electron) {
        started = true;
        const env = { ...process.env };
        delete env.ELECTRON_RUN_AS_NODE;
        spawn(process.execPath, ["--hidden"], { detached: true, stdio: "ignore", env }).unref();
        process.stderr.write(dim("Starting MoonlightC…\n"));
      } else if (!started && i === 0 && !fs.existsSync(FILE)) throw new Error("MoonlightC isn't running. Open it, then try again.");
      if (i > 20 && e instanceof Error && !/fetch failed|ECONNREFUSED|ENOENT/.test(String(e.cause ?? e.message))) throw e;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("MoonlightC didn't start. Open it, then try again.");
}

const listModels = (m) => {
  if (!m.models.length) return console.log("No models yet. Open MoonlightC > Models and keys to add one.");
  for (const x of m.models) console.log(`${x.name === m.current ? "*" : " "} ${x.name}  ${dim(x.company)}`);
};

/** One answer, streamed to the terminal. Returns the text, or undefined if it failed or was stopped. */
async function answer(history, session, signal) {
  let text = "";
  let failed = false;
  await call(
    "ask",
    { model, messages: history, session },
    (c) => {
      if (c.model && tty) process.stdout.write(dim(`${c.model}\n`));
      if (c.text) process.stdout.write(c.text), (text += c.text);
      if (c.error) (process.stdout.write(`${text ? "\n" : ""}${red(c.error)}`), (failed = true));
    },
    signal,
  );
  process.stdout.write("\n");
  return failed ? undefined : text;
}

async function piped() {
  if (process.stdin.isTTY) return "";
  let s = "";
  for await (const d of process.stdin) s += d;
  return s.trim();
}

async function main() {
  const models = await connect();
  if (ask === "--models") return listModels(models);
  const input = await piped();
  if (ask || input) {
    const text = [ask, input && `\n\n${input}`].filter(Boolean).join("");
    const ok = await answer([{ role: "user", text }], `once-${Date.now()}`);
    process.exitCode = ok === undefined ? 1 : 0;
    return;
  }

  // A conversation.
  console.log(dim(`MoonlightC · ${model ?? models.current ?? "no model yet"} · /help for commands, /exit to leave`));
  let history = [];
  let session = `term-${Date.now()}`;
  let running;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: "> " });
  rl.on("SIGINT", () => (running ? running.abort() : (rl.close(), process.exit(0))));
  rl.prompt();
  for await (const line of rl) {
    const q = line.trim();
    if (!q) {
      rl.prompt();
      continue;
    }
    if (q === "/exit" || q === "/quit") break;
    if (q === "/help") console.log(HELP);
    else if (q === "/models") listModels(await connect());
    else if (q === "/new") ((history = []), (session = `term-${Date.now()}`), console.log(dim("New conversation.")));
    else if (q.startsWith("/model")) {
      model = q.slice(6).trim() || undefined;
      session = `term-${Date.now()}`;
      console.log(dim(model ? `Next answers use "${model}".` : "Using MoonlightC's current model."));
    } else {
      history.push({ role: "user", text: q });
      running = new AbortController();
      const text = await answer(history, session, running.signal).catch((e) => (running.signal.aborted ? (console.log(dim("\nStopped.")), undefined) : Promise.reject(e)));
      running = undefined;
      if (text === undefined) history.pop();
      else history.push({ role: "assistant", text });
    }
    rl.prompt();
  }
  rl.close();
}

main().catch((e) => {
  console.error(red(e instanceof Error ? e.message : String(e)));
  process.exit(1);
});
