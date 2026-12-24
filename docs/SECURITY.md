# MoonlightC security model

Report vulnerabilities privately through GitHub's "Report a vulnerability" button on the repository (Security tab).

## Secrets (API keys, tokens)
- **Web:** stored in the browser's localStorage on the user's device. They leave the device only inside a request to our
  API routes, which use them for that one provider call. Keys and message content are never stored or logged server-side.
- **Desktop:** stored in the OS keychain via Electron `safeStorage` (DPAPI / Keychain / libsecret); localStorage holds
  only blanks. Cloud sync to Supabase Vault comes with accounts (Phase 1).
- **Mods and artifacts** run in sandboxed iframes without `allow-same-origin`, so they can't read localStorage. Covered by
  e2e tests (`artifacts open in a sandbox that can't read the app's keys`).

## Server routes (`apps/web/src/app/api`)
- `src/proxy.ts` rejects any `/api` request whose `Origin` isn't MoonlightC itself, so other sites can't use a visitor's
  browser against our API. In the desktop app it also requires a loopback `Host` (blocks DNS rebinding).
- SSRF: user-supplied URLs (custom providers, connectors, `fetch_url`) must be public `https://` hosts. Private ranges,
  localhost, link-local and `.local/.internal` are refused; every redirect hop of `fetch_url` is checked again.
  Known limit: hostnames that resolve to private IPs aren't resolved and checked (documented in `server-guard.ts`).
- Errors returned to users are rewritten into plain messages; raw provider errors are truncated.

## Desktop app (`apps/desktop`)
- Windows run with `contextIsolation`, `sandbox`, no `nodeIntegration`. Pages get only the functions in `preload.cjs`.
- Every IPC handler checks the sender's URL is the app's own local origin.
- Navigation is locked to the local origin; other links open in the system browser. `openExternal` allows https only.
- `openPath` opens folders only (never files), and refuses shell metacharacters when launching editors.
- Permission requests are limited to microphone, notifications and clipboard write.
- Terminals are real shells by design; they start only when the user opens one.
- **Local MCP connectors** (commands on the user's computer) run only after the user approves the exact command line in
  a native OS dialog. The approval list is written by the main process; the web layer can't add to it.
- The bundled server listens on 127.0.0.1 on a random port.

## AI computer use (desktop, this PC)
- Each session must be approved by the person at the PC in a native dialog (pages can't approve it themselves).
- A blue frame and a banner show the whole time; the in-app banner has a Stop button.
- Global panic hotkey **Ctrl+Alt+Shift+M** ends the session from anywhere. Sessions end by themselves after 15 minutes.
- Steps the model marks destructive, plus keystrokes/commands that look destructive (Delete, `rm -rf`, `format`,
  `Remove-Item`…), require a second native confirmation; refusing ends the session.
- Every session and step is written to an audit log (`computer-audit.jsonl` in the app's data folder). Typed text is
  recorded only as a length, never its content.
- Only models that can see screenshots in tool results are allowed (Claude, GPT, Gemini via their own APIs, Azure, Bedrock).
- The test-only auto-approve switch is ignored by installed (packaged) builds.

## Connectors (MCP)
- Every tool defaults to **Ask every time**; the chat shows the tool's input and waits for Allow/Deny.
- Users can set Always allow or Never per tool. Tools set to Never are not offered to the model at all.

## Mods
- Manifests are validated (`packages/mods-sdk`); scripts are downloaded once at install and pinned.
- Before install, the user sees everything a mod adds and every permission it asks for.
- Mod code runs in an opaque-origin sandbox and communicates only through `postMessage`, with messages checked against
  the sandbox's window.

## Files the AI can use (desktop)
- Folders are added only through the native folder picker in the desktop main process (`files:grant`); the list lives in `userData/file-grants.json`, which the renderer can't write.
- The local server re-reads the list on every call and resolves every path with the OS `realpath` (links and Windows short names included) before checking it is inside a shared folder. `..`, absolute paths elsewhere and links pointing out are refused (unit-tested).
- Reading is allowed; writing always needs the person's "Allow once" in the chat. Every list/search/read/write is appended to `userData/file-audit.jsonl` and shown in Settings > Files.

## Chrome extension (`apps/extension`)
- The page bridge runs only on moonlightc.vercel.app (the published zip strips the localhost entries used by tests); the background script also checks the sender's origin against the same list.
- The side panel frames `/panel`, the only page any extension may frame, and only this extension's ID (`frame-ancestors`). The bridge ignores every other frame.
- "Use the tab I'm on" is a switch in the extension's own bar, off by default. The web page inside the panel can't turn it on. Turning it on shares the tab in front. While on, the tab in front when a message is sent is shared too and becomes the one used for that answer (never a Chrome page or MoonlightC itself). Stop on the banner, the shortcut, or the switch turns it off and stops every tab.
- Only shared tabs are usable; a banner (closed shadow root) shows on each, with Stop. Sharing ends after 15 idle minutes; Alt+Shift+M stops all.
- Risky clicks and submits (buy, pay, send, delete, submit…) are confirmed in an extension popup window that web pages can't draw over or click; Deny is focused by default; no answer in 2 minutes means no.
- Claude Code on the home PC can use the shared tab through a one-reply MCP server on 127.0.0.1 (random secret, requests with an Origin refused). The PC only takes an answer from the device it asked. Those replies never run with Bypass permission.
- `/api/panel-session` gives the sign-in cookies to MoonlightC's own page in the panel's frame. Requests that aren't same-origin (`Sec-Fetch-Site`) get 403. The cookies were already readable by the same page in a normal tab.
- `browser_open` with `newTab` works only while the switch is on or a tab is shared.
- Actions are logged in `chrome.storage.local` and shown under Activity in the side panel.

## Claude plugins
- Fetched from public GitHub in the browser; nothing executes. Skills and commands are text for the model; agents become modes. Local (stdio) MCP servers from plugins go through the same desktop approval dialog as any local connector. Hooks, `bin/`, LSP and monitors are refused and listed before install.

## Usage stats
- `/api/track` keeps only event names and short `[\w.:/-]` values (unit-tested), plus country, device type, OS and browser. No message content, file names or keys. EU/EEA/UK/CH: nothing is recorded without consent. Anonymous events are limited to download counts.

## Remote control (SPEC §8)
- Realtime channels `device:<id>` are private; RLS on realtime.messages admits only the device owner with an aal2 session (both ends). Off by default (Settings > Remote control on the PC).
- The PC approves each device in a native prompt (optional remember, revocable); every bridge call re-checks the approved tiers. Files are limited to the home folder (links resolved). Orange frame while connected, Ctrl+Alt+Shift+M ends AI and remote sessions, 15-minute idle timeout, audit log.

## Database functions (Supabase advisor notes, all intentional)
- `delete_my_account`, `export_my_data`, `get_my_connection_key`, `set_connection_key`, `can_use_device_channel` act only on the caller's own rows. `admin_overview` refuses non-admins. `log_download` (anonymous) only inserts a fixed event for six known system names. `handle_new_user` and `is_admin` are not callable through the API.

## Not built yet (tracked in PROGRESS.md)
- Remote control from other devices (SPEC §8): MFA, device pairing and approval, relay, remote screen/terminal/files.
- Accounts, RLS and Supabase Vault (Phase 1).
