# Decisions

## 2026-10-13 Monorepo grows on demand
What: start with `apps/web` only; add `packages/*` (ui, core, agent, mods-sdk) in the phase that first needs them.
Why: no empty scaffolding; SPEC layout stays the target. Alternative: create all packages now (dead code until Phase 2+).

## 2026-10-13 Next.js 16.4 + React 19.3 + Tailwind 4, TypeScript 5
What: versions from create-next-app@16.4.0. TypeScript 7 exists but Next's template pins ^5; stay on 5 until Next supports 7.
Why: avoid toolchain breakage. Alternative: TS 7 (faster, unproven with Next).

## 2026-10-13 Tests: Vitest (unit, src/) + Playwright (e2e/, desktop + Pixel 7 projects)
Why: fast, standard; mobile project covers the 360px quality bar early.

## 2026-10-13 Provider layer: 4 AI SDK packages, not 13
What: native SDKs for Anthropic, OpenAI, Google; `@ai-sdk/openai-compatible` for OpenRouter, xAI, Mistral, DeepSeek, Groq,
Together, Perplexity, Cohere (compat API) and custom URLs. Model lists fetched live from each provider's /models endpoint;
that same call validates the key. Pricing shown only where the API publishes it (OpenRouter).
Why: fewer deps; all these expose OpenAI-compatible chat. Alternative: one package per provider (swap in if a provider needs
features the compat layer lacks). Azure OpenAI and AWS Bedrock still to add (different auth).

## 2026-10-13 Unreleased phases live on branches
What: phases that can't pass their gate yet are built on `phase-N-*` branches (Vercel preview URLs), merged to main only after the gate.
Why: SPEC "never let unfinished phases leak visible UI into production".

## 2026-10-13 Voice typing: Whisper via the user's OpenAI or Groq key, browser speech as fallback
What: fixed Whisper ids `whisper-1` (OpenAI) and `whisper-large-v3-turbo` (Groq); these are stable ids, not "latest" aliases.
If neither key exists, use the browser's SpeechRecognition (audio goes to the browser vendor; the button tooltip says so). Hidden if neither works.

## 2026-10-13 Desktop = Electron running the same Next.js app as a local server
What: apps/desktop spawns the Next "standalone" build (DESKTOP_BUILD=1) on 127.0.0.1:<random port> using Electron's own
Node, and opens it in a sandboxed window. Desktop-only features go through a small preload bridge (`window.moonc`).
Why: one UI codebase, API routes work offline for local models, no duplicate chat engine. Alternative: static export (no
API routes) or loading the hosted site (not offline).
Security: contextIsolation + sandbox, no Node in pages, IPC checks the sender URL, navigation locked to the local origin,
/api rejects cross-origin requests and non-loopback Host headers (DNS rebinding).

## 2026-10-13 SQLite + sync deferred until accounts exist
What: desktop keeps chats in Chromium localStorage (persisted on disk under userData) for now; keys go to the OS keychain
via safeStorage. SQLite arrives with Supabase sync (needs the database first).
Why: avoid a native module and a migration with nothing to sync against yet.

## 2026-10-13 Ship finished phases 2-8 to production before Phase 1
What: merge PR #1 (chat, site, PWA, desktop downloads page, studio, connections, customization) to main while accounts wait
on the Supabase slot (OWNER_TODO #1).
Why: everything visible works end to end on the device (no accounts needed); keeping it on a protected preview gave the
owner nothing usable. Account-only features stay hidden until Phase 1. Alternative: wait for the owner (blocked indefinitely).
Rollback: Vercel "Instant Rollback" to the previous production deployment.

## 2026-10-13 Owner UX requests: Settings, Chat/Code switch, Auto model, no Compare
- What: removed Compare; Connectors, Plugins & mods, Local models, Appearance, Modes, keys and privacy moved into one Claude-style Settings screen; Chat/Code switch at the top of the sidebar; mode menu shows pinned modes (General, Deep Research, Private) with the rest under "More options"; "Auto" model routes each message by task type to models the user assigns in Settings.
- Why: owner asked for it (fewer top-level items, coding as its own tab, settings like Claude's).
- Alternatives: an AI classifier for Auto (costs a model call per message; keyword rules first, upgrade if picks are wrong); keeping Compare behind a setting (owner said not needed).

## 2026-10-13 Claude plugins run inside MoonlightC (partial support, shown honestly)
- What: install Claude Code plugins from GitHub in the browser (GitHub tree API + raw files, the visitor's own rate limit). Skills: listed in the instructions, full text loaded on demand through a browser-side load_skill tool. Commands: slash commands with $ARGUMENTS/$1. Agents: modes. MCP: remote servers connect like other connectors; stdio only in the desktop app with its approval prompt. Hooks, bin/, LSP, monitors and shell snippets are listed as not supported before install.
- Why: owner wants "the same plugins as Claude". These parts map cleanly onto a chat app; the rest needs Claude Code's local runtime.
- Alternatives: server-side fetching (shared Vercel IP would hit GitHub's anonymous limit fast); running hooks/scripts (unsafe in a browser, needs a sandbox).

## 2026-10-13 Website is always light ("daytime moon")
- What: the marketing pages ignore the device's dark mode: pale lilac/blue/peach sky gradients, indigo-to-fuchsia gradient buttons and headline, and a pearl moon whose shadow side lets the sky show through. The app itself still follows light/dark.
- Why: owner disliked the dark site and the moon against the blue background; asked for clean with lots of gradients.
- Alternatives: a light and a dark variant (owner didn't want dark); a static moon image (the shader is small and now starts after load).

## 2026-10-13 Chrome extension: per-tab sharing, approvals in the extension's own window
- What: MV3 extension in apps/extension. The web app talks to it only through a bridge script that runs on moonlightc.vercel.app (localhost only in the test copy; the zip strips it). Only tabs the person shares are usable; a banner shows on them; risky clicks/submits are confirmed in an extension popup window (Deny is the default), sharing ends after 15 idle minutes, Alt+Shift+M stops all, actions are logged.
- Why: owner asked for browser/screen access through an extension. Confirming inside the page could be clickjacked by the page; an extension window can't be.
- Alternatives: externally_connectable with a fixed extension ID (needs a signing key and breaks when published under a new ID); approving in the chat (the AI SDK's client-tool approval path is less certain). Remote use from another device waits for Supabase (Phase 5).
- Updating: after changing apps/extension, run `pnpm --filter @moonc/extension zip` and commit the zip.

## 2026-10-13 First-party usage stats instead of PostHog (for now)
- What: /api/track writes event names plus a few short plain values to the Supabase events table (signed-in people; anonymous download counts via the server key). /admin reads them through admin_overview(). EU/EEA/UK/CH visitors are asked first; elsewhere it's disclosed in the privacy policy.
- Why: covers every /admin number in SPEC §3 without a third-party key or extra cookie; PostHog needs an owner account and key.
- Alternatives: PostHog (add later if the owner wants session replays or funnels; events can be forwarded).

## 2026-10-13 Chat | Cowork | Code, each with its own sidebar
- What: three modes like Claude. Chat sidebar: Projects, Studio, Subscriptions (+ Automations on desktop), project folders, 15 most recent chats, "All chats" page for the rest. Cowork: tasks list plus an access bar; files, screen control and browser tools are only offered in Cowork. Code: editor-style dark sidebar with folders of code projects, Terminal and Local projects (renamed from My AI Projects) on desktop. Memory and Usage moved into Settings.
- Why: owner asked for a clean sidebar tailored to each mode and for Claude-like projects, cowork and permission modes.
- Recent limit: 15 (pinned chats count toward it and sort first); everything else is one click away and searchable.
- Code permission modes: Ask (apply/reject each change), Auto-accept (default), Plan only (no file tools), Bypass (connector tools run without asking; confirmation dialog; tools set to "never" stay blocked; computer use is never bypassed).

## 2026-10-13 Sync and keys without a server secret
- What: signed-in devices sync chats (+messages), settings (a safe subset, never tokens) and connections. Keys go into Supabase Vault via set_connection_key and come back only to their owner via get_my_connection_key. Account deletion and anonymous download counts use security-definer functions, so the web server holds no Supabase secret key.
- Why: one account on PC and phone must see the same chats and keys (Phase 1 gate); the owner can't hand over a service key, and fewer secrets on the server is safer.
- Trade-off: a signed-in session can read its own keys (same trust as keeping them in the browser, which is how it already worked). Conflicts: last change wins per chat and for settings.
- Admins: private.admin_emails (not exposed through the API, not in the repo) marks the owner's account admin at sign-up.

## 2026-10-13 Remote control over Supabase Realtime (screen as JPEG frames for now)
- What: each desktop app registers in public.devices; remote sessions use private Realtime channels device:<id> whose RLS only admits the owner with an aal2 (two-step) session on both ends. The PC approves each device in a native prompt (optional remember), and every bridge call re-checks the approved tiers (view, control, files, terminal, chat). Screen streams as ~1024px JPEG frames on request (about 2 per second), not WebRTC.
- Why: no port forwarding, no extra server, and the strongest checks live in the database and on the PC. JPEG frames work everywhere without a TURN server; WebRTC can replace them later for smoother video.
- Safety (SPEC §8): off by default, MFA required, per-device approval and revoke, orange on-screen frame, Ctrl+Alt+Shift+M ends AI and remote sessions, 15-minute idle timeout, audit log in Settings > Remote control. Files are limited to the home folder.

## Home PC = remote-control channel + client-side AI tools (2026-10-13)
What: "Make this my home PC" flags one device (devices.is_home). Cowork on another device connects over the existing remote-control channel (files + terminal tiers, approved on the PC) and the AI gets pc_list_files / pc_read_file / pc_write_file / pc_run_command, executed in the browser through that channel. Writes and commands also need Allow on the device you're using.
Why: reuses the already-audited remote path (aal2 + RLS, PC-side tier checks, home-folder jail, panic key); no new server or tunnel.
Alternatives: a relay server running the AI on the PC (more moving parts, PC must hold the keys); SSH/tunnels (setup the owner can't do).

## Background changes skip the Settings save bar (2026-10-13)
What: updateNow() applies a change to both the live state and the saved snapshot; used for defaults picked automatically (local models found, first key added) and memories the AI saves. The unsaved check compares by value.
Why: those changes made Settings look unsaved and blocked leaving it.

## Quick connect = open key page + pick up the copied key (2026-10-14)
What: tiles for Claude, ChatGPT, Gemini… open the company's API-key page; when the app regains focus it reads the clipboard (desktop: only text shaped like a key; web: browser permission) and connects automatically.
Why: Anthropic, OpenAI and Google offer no OAuth flow that issues API keys to third-party apps; OpenRouter (which does) stays as its own sign-in.

## Home PC models in Chat via a client-side transport (2026-10-14)
What: a hidden "home-pc" connection lists the PC's Ollama models while connected; chat-view routes those requests over the remote link instead of /api/chat. Local and home-PC connections are never synced.
Why: the models only exist on the PC; the server can't reach them.

## Remote screen as WebRTC video (2026-10-14)
What: the PC streams its screen over a direct WebRTC connection; the existing private Realtime channel carries the offer/answer; public STUN (Google, Cloudflare) only tells each side its address. If the network blocks it, JPEG pictures over Realtime (drawn after decoding, so no flicker). The desktop app grants one screen capture only within 10 s of a connected device with "see the screen" asking; ending the session (panic key, timeout) stops the stream.
Why: polling JPEG screenshots over Realtime gave a few frames a second and flickered.
Alternatives: a TURN relay (works on stricter networks, costs money; add if picture fallback is common).

## Staff panel access = admin account + two-step code, no shared password (2026-10-15)
What: Settings > Staff and /admin show only for profiles.is_admin; the people/errors/live functions also require aal2.
Why: a password in the code would be public on GitHub; the owner's account with two-step sign-in is stronger. Keystrokes and message content are never recorded (privacy, law, and the app's own promise).

## PC access without the code, and allowed places (2026-10-18)
What: an account switch (off by default) lets signed-in devices reach the owner's PCs without two-step sign-in; turning it on needs the code once, off needs nothing. Separately, a PC can allow remote control only from chosen networks/countries, using location notes signed by the website (HMAC, 5-minute expiry) and checked by the PC.
Why: the owner asked for code-free access in emergencies and for a location lock. The trade-off (password alone reaches the PC) is stated next to the switch.

## 2026-10-21: Admin mode for remote control (opt-in, off by default)
- **What:** a scheduled task starts MoonlightC elevated at logon, and UAC prompts move off the secure desktop
  (PromptOnSecureDesktop=0). Remote sessions can then see and answer UAC/PIN prompts (the owner types his own PIN),
  and the remote terminal is admin. One UAC "Yes" to turn it on or off; a warning is shown first.
- **Why:** the owner was locked out remotely by Windows prompts that no non-elevated app can see or answer.
- **Alternatives:** a SYSTEM service that injects input on the secure desktop and the sign-in screen (the TeamViewer
  model): more power and much more attack surface, not built. Turning UAC off entirely: rejected.
- **Not covered:** the Windows sign-in screen after a restart. The fix for that is "sign in by itself" (netplwiz), where
  the owner types the password himself.

## 2026-10-22: Admin mode retired
- **What:** admin mode can no longer be turned on; Settings only offers turning it off, which restarts MoonlightC with normal rights.
- **Why:** a self-test on the owner's PC showed Windows refuses every live screen capture (getDisplayMedia, desktop source) for the app running elevated ("Could not start video source"), while the same calls work at normal rights. That forced slow pictures for remote control.
- **Instead:** "sign in by itself" covers the post-restart sign-in screen; UAC prompts can be avoided rather than answered remotely.

## 2026-10-24: Relay stays on Cloudflare (owner's key = owner only)
- **What:** the owner's Cloudflare TURN key serves only the owner account (capped at 200 h/month, inside the free 1,000 GB).
  Everyone else brings their own free Cloudflare key (Settings > Account) or gets pictures on blocked networks.
- **Why:** sharing one free key doesn't scale and could cost the owner money; the owner has no budget.
- **Alternative parked:** a self-hosted relay (coturn) on Oracle Cloud Always Free (10 TB/month), for when MoonlightC
  needs to give relay to many users. Needs the owner's sign-up (card check).

## 2026-10-29 Security levels replace "Connect to my PCs without the code"
- What: four levels per account (private.security_levels; default Strict). 0 Password only, 1 Balanced (files/terminal need aal2), 2 Strict (channel needs aal2), 3 Maximum (code within 15 min per session). Lowering needs aal2, raising never.
- How: channel access in RLS (can_use_device_channel: aal2 or level<=1). Per-tier and freshness checks on the PC: the viewer sends /api/attest's HMAC-signed note with uid, aal and last two-step time (read from a Supabase-verified token); the PC verifies it at /api/attest/verify and compares uid with its own account.
- Why: owner asked for levels changed with 2FA; fixes review H1 (password-only session silently reaching files/terminal) for anyone who picks Balanced or above.
- Alternatives: freshness in RLS (rejected: the PC host joins the same channel and would be cut off after 15 min); sending the viewer's token to the PC (rejected: leaks a bearer token).

## 2026-11-05: Free a stuck remote press from the watchdog thread
What: if a remote device holds a mouse button and the main thread goes silent for 3 s, the watchdog thread sends the mouse-up.
Why: a press on the app's own X or title bar deadlocks the main thread (reproduced on CI). It covers every native click loop, with about 10 lines.
Alternatives: moving input to a separate process with a direct line from the page (the right design if more input needs to survive a stuck main thread; much larger change); a frameless window (still has drag loops and menus).

## 2026-11-06: Small admin helper for Windows' credential box, not admin mode
What: an opt-in helper with administrator rights sends a remote device's input to CredentialUIBroker.exe only. It lives in Program Files so a normal program can't replace it, and MoonlightC stays at normal rights.
Why: the owner wants to type their PIN into a passkey prompt remotely. Windows ignores normal apps there since January 2026; KB5080542 lists elevated apps and UIAccess as what's still accepted. Admin mode already failed because an elevated app can't capture the screen live.
Risk accepted by turning it on: Microsoft made this change on purpose and calls elevation a temporary mitigation for controlled setups. Anyone in remote control can type into that box, though they'd still need the PIN. The PIN is never stored, sent to the helper only while typed, and never logged. The AI's computer use can't reach it.
Alternatives: UIAccess helper (needs a trusted code-signing chain; a paid certificate or a self-made root on the PC); SYSTEM service (1-2 days, much more power than this needs); a stored PIN typed automatically (rejected: anyone in remote control could sign in as the owner).

## 2026-11-07: Keep this PC awake is a switch, off by default
What: a setting that stops Windows sleeping the PC by itself while MoonlightC is open. The screen may still turn off.
Why: the owner's PC slept while they wanted it reachable. MoonlightC starts with Windows and hides, so "open" can mean always; that would drain laptops if it were on for everyone.
Alternatives: changing the Windows power plan (changes a system setting, and stays after the app closes); only the existing remote-control blocker (depends on the page having loaded).

## 2026-11-08: The website is always light; the app defaults to dark
What: home, download, privacy and terms always render light (white and silver) and ignore the app's theme. The app starts dark; people can change it.
Why: the owner's call. People look at the site in the day and use the app at night, and white stands out against other AI sites.
Alternatives: one theme for both (the site followed the device before); a site theme switch (owner said no).

## 2026-11-08: The website's demo video is the real app with scripted answers
What: the demo is filmed from the real web app; only the AI's replies come from a local stand-in server, and the page says so.
Why: real AI calls would cost money (owner: don't spend), and scripted answers keep the video the same every time it's re-filmed.
Alternatives: hand-built animated mockups only (looked fake to the owner); filming with a real key (costs money, answers change).

## 2026-11-09: Website drops gradients and template effects; real icons
What: solid navy buttons and solid text (no gradient headlines, button shine, cursor glow, 3D card tilt or fade-up on every card); line icons from Phosphor; AI brand marks from Lobe Icons (MIT, in public/brands); home "Download" goes to the Download page.
Why: owner said the gradient text and two-line download button looked AI-generated and asked for real icons and a professional, clean look.
Alternatives: keep the gradients but tone them down (still read as templated); Simple Icons for brands (has no OpenAI mark).

## 2026-11-09: Remote control tuned toward Moonlight, within what a browser allows
What:
- The viewer asks the PC to start sharp (x-google-start-bitrate).
- The PC allows 20 Mbps on direct routes (8 through the relay) and marks video high-priority on the network.
- The PC reports its encoder over the existing data channel.
- The viewer shows Speed details: estimated delay with a breakdown, resolution, data rate, and whether the video chip is used where Chrome exposes it.
Why: owner asked for Moonlight-like speed. Moonlight's custom UDP protocol and native decoders aren't available to web pages. WebRTC already gives UDP transport, hardware encode/decode, no jitter buffer and lossy mouse moves (all in place before this).
Alternatives: a native streaming helper in the desktop app (C++/Rust, much bigger, needs signed builds); WebCodecs + WebTransport (needs a server per stream; no peer-to-peer).

## 2026-11-10: App pictures on the website are imported, not linked by path
What: screenshots and lesson posters are imported in `src/components/site/media.ts`, so each address carries a fingerprint of the file.
Why: re-filmed pictures saved under the same name kept showing the old version, because the image optimizer caches by address.
Alternatives: renaming files on every re-film (easy to forget); turning image optimization off (slower pages).

## 2026-11-11: "Free" in the model menu, built in (inspired by FreeLLMAPI) rather than bundling FreeLLMAPI
What:
- Companies with official free plans are marked in core. Cerebras was added.
- "Free" sends each message to the person's free-plan keys. The server's fallbackModel moves to the next model on 402/403/404/408/429/5xx or a network failure, before the answer starts.
- Each answer names the model that wrote it. Each key has an "In Free" switch, on by default, with a warning about keys that have billing turned on.
Why: owner asked to build FreeLLMAPI into the app. A built-in pool needs no extra server and works on every device, and failover runs on keys the person already pastes here.
Kept out: FreeLLMAPI's small gateway services, some of which log prompts for training or need ID checks. Only first-party companies with official free plans are included. A running FreeLLMAPI server still works as Custom.
Alternatives: bundle the FreeLLMAPI server in the desktop app (desktop-only, a second process to keep running); a link-only mention (doesn't build it in).

## 2026-11-12 Free: every model, with rest periods (FreeLLMAPI's approach, built in)
- What: Free now uses every chat model from each free-plan company (not just the best 2), adds NVIDIA, Z.ai (flash models only), Ollama Cloud, SEA-LION and LongCat, and remembers models that hit a limit (company's Retry-After, else 10 min for 429, 1 day for not-on-plan 402/403/404, 1 min for outages) so the next message skips them. Up to 16 tries per message.
- Why: each model has its own free daily limit, so the total free allowance is the sum over all models and companies (how FreeLLMAPI gets ~7B tokens a month). Owner wanted that inside MoonlightC, not a second app.
- Not copied: gateways that log prompts for training or need ID/Telegram checks, keyless shared-IP services, multiple accounts per company (against their terms).
- Alternatives: run FreeLLMAPI and connect it as Custom (still works).

## Site: silver surfaces, fine grain, tabbed sections (2026-11-18)
- What: the marketing site's page color is a silver-white (#eceef2) with a fine SVG grain; cards and buttons are light brushed metal. Home has two tabbed sections ("One app. Four superpowers." and "Wherever you are.") with a pill tab bar over one panel.
- Why: the owner asked for a cleaner, grey-silver look with an iPhone-like texture, and liked the in-page tabs on claude.com's Claude Code page, but did not want a copy of it.
- Alternatives: a side list next to the panel (too close to Claude's page); a texture image file (the inline SVG noise needs no download).

## PC storage: one folder, bytes only, direct link (2026-11-19)
- What: other devices on your account keep files in "~/MoonlightC Storage" on a PC (Settings > PC storage, off by default, switchable only at the PC). The PC only reads and writes bytes in that folder (desktop/src/storage.mjs + storage-core.mjs): names cleaned, links resolved before checking, no open/run, Windows "downloaded from the internet" mark on every file, deletes go to the Recycle Bin, a space limit plus 5 GB kept free, every change in the activity log. With remote control off, the PC answers storage requests only.
- Transfer: requests over the PC's private channel; file bytes over a WebRTC data channel (STUN only, never the metered relay; ~24 MB/s locally). Without a direct route, files up to 25 MB go over the channel.
- Why: the owner wants a Chromebook to use the PC's disk "like a cloud" without anything being able to run on the PC.
- Alternatives: reusing the home-folder "files" permission (too broad, 25 MB cap); Supabase Storage (costs money, not the PC's disk); the TURN relay for big files (metered).

## Community library and Friends (2026-11-19)
- What: one "Community" view (browse, Try it, Add, Report; a guided maker per kind with live preview) and one "Friends" view (add by exact username, live 1:1 chat, Ask AI). Supabase tables creations/friendships/direct_messages with RLS; friendship writes only via RPCs; only friends can message; 30 messages/minute; 3 reports hide an item.
- Why: the owner wants people to make and share their own themes, modes, commands, setups and mods, and to chat with friends.
- Alternatives: a GitHub-hosted mod registry only (needs coding, not user friendly); a people directory (privacy risk, so exact username only); group chats (later, if wanted).

## 2026-12-12: Claude Code in Code projects works in a real project folder
- What: ~/MoonlightC Projects/<name>-<id8>; project files written before each run, read back after (text files only, skips node_modules/.git/build, 1 MB caps), applied as one recorded change.
- Why: Claude Code ran in the home folder and edited files anywhere, so the project and its preview never changed.
- Alternatives: give Claude Code MoonlightC's write_files tool via MCP (more moving parts); keep home folder (the bug).

## 2026-12-12: Security: post-quantum and headers
- What: no app-level crypto change. Vercel and Supabase already use hybrid ML-KEM TLS for Chromium clients (the web app and Electron 44). Added X-Frame-Options/frame-ancestors, nosniff, Referrer-Policy. PC storage hard-capped at 100 GB.
- Why: owner asked for quantum-safe, hard-to-hack. Rolling our own crypto would make things weaker; the real risk is account takeover, already guarded by two-step sign-in for remote control and storage.

## 2026-12-13: PC storage is end-to-end encrypted with post-quantum keys
- What: every storage session starts with a fresh hybrid handshake (ML-KEM-768 via @noble/post-quantum 0.8 + WebCrypto X25519), HKDF-SHA-256 over both secrets bound to the transcript, one AES-256-GCM key per direction; every request/answer (file bytes included) sealed, replay-checked by counter. PC refuses unsealed storage requests. No long-term keys stored (forward secrecy).
- Why: owner asked for the most secure storage possible, including against quantum computers. WebRTC DTLS and the Realtime fallback were classical, and the relay could read fallback traffic.
- Limits: who may connect still rests on the account (two-step sign-in) and the PC; at-rest files are plain on the PC's own disk (use BitLocker for that).
- Alternatives: long-term PC key published in the DB (the DB host could swap it anyway, so no real gain); ML-DSA signatures (no trust anchor beyond the account).

## 2026-12-16: own drag handle for panels; folder sync for the project terminal
- What: one small Resizer component sets a CSS variable per panel. While a project terminal is open, the folder and the project are compared every 2 s against their last common copy: a file changed on disk wins, otherwise the project's copy is written.
- Why: no re-rendering while dragging, no new dependency, works for every panel. Comparing with the last common copy means neither side deletes the other's new files.
- Limits: if the same file changes in both places within 2 s, the folder's version wins (the history entry can undo it).
- Alternatives: react-resizable-panels (wraps the whole layout); a native file watcher (more code in the PC app, same merge needed).

## 2026-12-16: Sign in button for Claude Code instead of a stored one-year token
- What: when Claude Code is signed out, the chat offers Sign in. It runs Claude Code's own `claude auth login`; the browser is usually signed in already, so it is one approval.
- Why: MoonlightC never sees or stores the login.
- Alternatives: `claude setup-token` (lasts a year, but MoonlightC would have to keep a long-lived secret; needs the owner's OK).

## 2026-12-18: `moonlightc` terminal command asks the running app
- What: a small Node script run by MoonlightC.exe itself (ELECTRON_RUN_AS_NODE), talking to the app over 127.0.0.1 with a per-start secret; the app's window answers with the normal chat pipeline.
- Why: keys and connections live in the app; no Node install needed, no second copy of the provider code, Claude Code works too. The .cmd goes in WindowsApps, which Windows already puts on PATH, so no PATH edit.
- Alternatives: an npm package (public release, needs keys of its own); adding the install folder to PATH (system setting change).

## 2026-12-18: Claude plan limits read through Claude Code's own sign-in
- What: the desktop main process reads ~/.claude/.credentials.json and calls the same usage endpoint Claude Code's /usage uses. Only percentages and reset times reach the window; the token never leaves the main process.
- Why: the owner wanted real 5-hour and weekly limits with no typing. Anthropic has no public API for plan limits.
- Alternatives: manual plan prices (owner said no), scraping claude.ai (needs the browser session). Risk: the endpoint is undocumented, so the card hides itself when the call fails.

## 2026-12-18: Themes are families with a light and a dark side
- What: each theme name maps to a (dark, light) pair; Light/Dark/Device/Sun picks the side. Old light-only theme ids map to their family.
- Why: the owner wanted every theme in both modes and one color-mode control in Appearance.
- Alternatives: keep separate light and dark theme lists (confusing, duplicates).

## 2026-12-18: Uninstall feedback page on the website
- What: the NSIS uninstaller opens /goodbye after a real uninstall (skipped for updates and silent runs). One reason plus an optional note go to the events table via a security-definer RPC, no account.
- Why: the owner asked for an uninstall feedback form. App data stays in AppData by default, so no export step is needed in the uninstaller.
- Alternatives: a form inside the uninstaller (NSIS UI work, hard to test), Google Forms (third party).

## 2026-12-18: Desktop self-updater from published GitHub releases
- What: the app checks /releases/latest every 6 hours, downloads the x64 installer, verifies the SHA-256 GitHub lists for the asset, and shows "Restart to update"; install runs the NSIS installer with /S --force-run.
- Why: the owner wants Claude-style updates. The API only returns published releases, so drafts never reach anyone and publishing stays the owner's call.
- Alternatives: electron-updater (needs latest.yml publishing changes and code signing to be smooth); manual installs by me (doesn't scale to users).

## 2026-12-18: Everything tab with an agent that proposes, you approve
- What: a 4th tab ("All") lists every session and agent task with search, filters, bulk move/trash, and "Send the agent": the model returns JSON steps (rename, move to folder, trash) shown as a checklist; Apply runs only the ticked ones.
- Why: the owner wants one place to manage all chats and send the agent to manage them. Trash keeps 30 days, so even approved deletes are recoverable.
- Alternatives: let the agent act directly with tools (no review step, risky for bulk changes).

## 2026-12-18: New-model notices
- What: every 6 hours the app re-reads each cloud company's model list, saves it, and toasts what's new with a "Try it" button.
- Why: the owner wants new models to show up by themselves, like Claude.

## 2026-12-18: Three tabs, with All chats inside Today

The owner wants exactly three tabs: Chat, Agent and Today. The Everything list (All) is no longer a fourth tab. It opens from an "All chats" switch at the top of Today, from the command palette, and from `?open=everything`. Ctrl+1 to Ctrl+3 switch tabs.

## 2026-12-22 Today becomes Inbox, modeled on Claude Duet
What: the third tab is now Inbox, one thread with MoonlightC. It writes first (daily brief, finished work, "Asking first" card with Allow once / Not now), you talk to it there, "TASK:" lines in its replies land in Tasks. Tasks is the second view. The All chats list (Everything tab) and its tidy agent are removed. Tabs are plain text with no icons.
Why: owner said the tabs looked kiddie, icons looked like AI slop, the list should not exist, and asked to copy how Claude Duet works (thread first, asks before acting).
Alternatives: keep Today plus a restyle (rejected by owner), a cards dashboard (Duet is thread-first).

## 2026-12-23 Tabs are Chat, Cloud, Agent, and the Agent takes calls
What: the old Agent tab (cowork) is labelled Cloud, the old Inbox tab is labelled Agent. Agent gets Call and Video call: speech to text, the person's chat model, then the device's voice, a sentence at a time. A video call sends up to 4 camera frames per turn. The transcript stays in the thread. lib/listen.ts is shared with Chat's Talk button.
Why: owner asked for these names and for a Muse/GPT-like way to talk to it. Works with any model and costs nothing extra.
Alternatives: OpenAI Realtime or Gemini Live (faster, hears tone, true video) need a paid or separate key and a relay for the key; do it if the owner wants it.
Limits: cutting in is a button, not by voice, because laptop speakers would trigger it. The desktop app needs a Groq (free) or OpenAI key to hear.

## 2026-12-24 The Chrome extension is a side panel chat
What: clicking the icon opens Chrome's side panel with the real web chat (`/panel`, ChatApp with `panel`) in a frame, under the extension's own bar with one switch, "Use the tab I'm on". The popup is gone. The manifest has a fixed public key, so the extension ID is stable and only that ID may frame `/panel`.
Why: owner wants to chat in it like the Claude extension. Framing the web app shares its models, keys and chats (Chrome gives an extension with host access the site's normal storage), so nothing is built or set up twice.
Alternatives: a second chat written inside the extension (duplicate code, keys copied into the extension); sharing the tab automatically without a switch (breaks the promise that nothing is seen until you allow it).
Limits: page scripts in the frame can't read the sign-in cookie, so sync, home PC models and account features stay in the full tab (changed the same day, see the next entry). No voice in the panel, because Chrome can't show the microphone prompt there. Anything that isn't chat opens in a full tab.

## 2026-12-24 PC models use the browser tab, and everything updates itself
What: the side panel gets the sign-in from `/api/panel-session` (same-origin only; the server is the only one that renews it, so your open tabs aren't signed out). It then links to the home PC like any other device. When a tab is shared, the PC app starts Claude Code with a small MCP server (`apps/desktop/src/browser-mcp.mjs`, 127.0.0.1, one secret per reply). Its calls go over the PC link to the device that asked, and the extension runs them with the same checks as before. Bypass permission becomes Auto for those replies, because web pages can hold hostile text.
Claude models come from OpenRouter's public list (`/api/claude-models`, hourly), because Claude Code can't list models and its "opus" shortcut still gives 5.5. The PC app installs a downloaded update after 10 idle minutes when nothing is running, and starts in the tray. It also keeps `~/MoonlightC Extension` current (only if that folder exists), and the extension restarts itself when that folder has a newer version.
Alternatives: Chrome's debugger permission for real mouse events (shows a warning bar on every tab, and is far broader), the Chrome Web Store for updates ($5, owner's choice), asking Claude for tool calls as plain text (works with old PC apps, but breaks easily).

## 2026-12-29 The website moves from Vercel to Netlify
What: the site runs at moonlightc.netlify.app (Netlify site `moonlightc`, free plan, settings in `netlify.toml`). Vercel switched off every site on the account on Dec 26 for passing the free Fast Origin Transfer limit. Its usage numbers for Dec 20 to 28 point to the reenvision-test project (57,350 uncached requests, 28,587 function errors) and not MoonlightC (5,173, no errors).
How to deploy: call the Netlify connector's deploy-site for the site and run the command it returns from a clean clone, never from the working folder. Pushing to main does not deploy. A live deploy costs 15 of 300 free monthly credits, so batch changes. When credits run out the site stops until the next month, it never bills.
Watch: requests through proxy.ts lose the visitor's address on Netlify, so /api/attest skips it. Only x-nf-* headers count there, and the country is dropped when a visitor added a forwarded address. The server's relay key (TURN_KEY_ID, TURN_KEY_API_TOKEN) was not moved. Chat replies are cut at Netlify's function time limit, shorter than Vercel's 300 s (not measured).
Alternatives: wait until 2027-01-25 (may not come back by itself), Vercel Pro (costs money).

## 2026-12-29 Back to waiting for Vercel
What: the owner doesn't want MoonlightC on Netlify for now. The Netlify site is private (visitor access: team login), not deleted. All app code points at moonlightc.vercel.app again. `netlify.toml` and the Netlify paths in proxy.ts and /api/attest stay, unused.
Why: owner's call. The public site is down until 2027-01-25.

## 2026-12-29 Clear window is a transparent window, not Windows acrylic
What: `transparent: true, frame: false` plus the title bar overlay, and the page paints a tint (`--clear-tint`). The choice lives in `clear-window.json` in the app's data folder, because Windows only lets a window be see-through from the moment it is made. Since 0.6.99 the switch opens a new window in the same place and closes the old one, so no restart (owner's ask). Making every window transparent all the time was the other way, but that puts the known resize and flicker risks on people who never use Clear.
Why: tested on Windows 26100. `backgroundMaterial: "acrylic"` drew flat grey. The transparent window showed what was behind it focused, unfocused and maximized. A copied wallpaper picture would miss live wallpapers.
Gel (0.6.99, owner's ask: no white stain, blurred like hand sanitizer): `glass.mjs` asks Windows itself for a blur with no color (SetWindowCompositionAttribute, state 4). The page adds only a 15% black shade in dark mode. GitHub's test machines have no graphics card, so Windows paints solid black there. The app reads three pixels after showing and goes back to plain see-through when they are pure black. That is what CI proves. The blur itself can only be seen on a real PC.
Watch: Windows rounds no corners on these windows, so the page clips itself (`data-filled` turns that off when the window fills the screen).

## 2026-12-29 Several PC windows: one main, the rest extras
What: New window opens another window with `--moonc-extra`. The first stays the main one: it lives in the tray and alone runs reminders, automations, repeating Agent jobs and remote control. Extras close for real, and ask first if they have a terminal, Claude Code or computer use running.
Shared data: every window saves the whole state to localStorage. Each remembers the chats it changed in the last 5 seconds and puts back any that another window's save dropped or had older (`store.ts`). Unsaved Settings edits and the picked model stay per window. In-memory copies (Agent tasks, inbox, channels, repeats, code projects) refresh when another window saves.
Why: smallest change that is safe. Alternative: move all state into the main process (a rewrite). Known limit: two windows changing the same setting in the same few milliseconds keep only the last one.

## 2026-12-29 Mac-like layout everywhere, glass panes in Clear
What: hierarchy comes from space and material, not lines. Borders under the header, tabs and start-screen rows are gone. Tabs are a segmented control (words only). In Clear, the title row moves into the window's own 36px bar (`.app-bar`), the sidebar floats as a rounded pane, and the message box uses the same `--pane` glass. The page's shade is one layer on body.
Why: owner called 0.6.99 too clunky and asked for an Apple feel without copying Apple. The bold, blurry text came from a tight text shadow, now wide and faint.
Readability: dark mode shades the desktop 30% by default (light 15%) and panes are smoke, not white, so text reads over a snowy wallpaper. The shade is a fixed layer (`body::before`). On body it would paint the whole canvas and ignore the rounded corners.
Alternatives: a separate "Mac" theme (one more setting to find), San Francisco as the font (Apple does not license it for Windows apps).

## 2026-12-29 Blur in a Clear window: Off, Light or Strong
What: Settings > Appearance > Clear window > Blur. Saved in `clear-window.json`, applied live to every open window (`glass.mjs`, accent states 0, 3 and 4). A PC that can't blur says so and stays Off.
Why: owner asked to control how much blur there is. Windows has no blur radius to set from an app.
Alternatives: a real slider needs undocumented DirectComposition calls (or changing Windows' own window manager, like DWMBlurGlass), which can crash the app or the desktop. Not worth it.
Watch: Light is the older Windows blur. Others report slow dragging and resizing with it on Windows 11 build 22621 and newer.

## 2026-12-29 Liquid glass motion in plain CSS
What: springs as CSS `linear()` curves, one small script (`components/glass.tsx`) that measures rows and sets variables. The blur choice is a slider with three stops.
Why: owner asked for lots of liquid glass animation. No new library, nothing loops, and reduced motion turns it off.
Alternatives: a motion library (more to download), real refraction (page effects cannot bend the desktop behind the window).

## 2026-12-29 The app is called Stjarna
What: owner picked the name. Visible text, shortcuts, window titles and the extension say Stjarna. Internal names stay MoonlightC (data folder, program file, installer files, sign-in links, repo, address).
Why: renaming those would sign people out, orphan their chats, or break updates from older versions, which look for MoonlightC-Setup files.
Alternatives: Skyndi (.com free). Moving the data folder (risk, no gain anyone sees).

## 2026-12-30 Logo is a rendered 3D star, not an SVG
What: a 20-point star rendered in Blender, butter yellow at the top to peach at the bottom, on a cream tile that the light tips melt into. Tiles are PNG, the bare star is `public/icons/star.webp`, the large source is `docs/brand/star.png`. Icons under 64 px use a bigger star in the tile.
Why: the owner turned down every flat drawing and picked this one, asking for sun shades only. Alternative: an SVG trace, which loses the soft light on the facets.

## 2026-12-30 Everything: one lead, several helpers, bounded rounds
What: a job is a loop. The lead either finishes it or hands out 2 to 4 pieces, helpers do them at the same time, the lead checks them and either sends out more or writes the result. At most 5 rounds, busy models are retried after 3, 15 and 60 seconds, finished pieces survive a restart.
Why: the owner wants to text a goal and have it not stop until it is done. The round limit keeps a model that never settles from spending without end. Alternative: a framework with tool calls for planning, which the smaller free and local models can't follow.

## 2026-12-30 The third tab is Orbit, an AI router
What: each job goes to the best connected model for its kind of work, and to another company's model when one fails. Free stays on free models, and the on-this-PC setup never leaves the PC. Claude Code and the home PC are used only when picked by hand.
Why: the owner's name and idea. Those two can change files, so they are never chosen automatically.

## 2026-12-30 Old messages become a note
What: past a size, everything but the last 8 messages is turned into a short note by the model, and only the note and the newest messages are sent. The full chat stays on screen and on disk. Claude requests also use prompt caching.
Why: resending the whole chat every time costs the most tokens. Alternative: dropping old messages, which forgets them.

## 2026-12-30 Dialogs in a Clear window blur the page, not the overlay
What: the page behind a dialog gets a filter blur, and the overlay has no backdrop blur.
Why: in a see-through window a backdrop blur is drawn over the sharp letters without hiding them, which looked like a glow.

## 2026-12-30 The PC app and the Chrome extension talk over 127.0.0.1
What: the extension asks the app for work over plain HTTP on this PC. The app writes its port and a new key into the extension's folder at each start, and has to prove it knows the key before the extension sends it. One browser at a time. The page in the app uses the same messages as in Chrome.
Why: Cloud and Claude Code on the PC can use a shared tab without the website in between. The rules on what may be touched stay in the extension. Alternatives: Chrome native messaging (needs registry entries and a second program), a WebSocket (a new dependency for the same result).

## 2026-12-30 Claude Code in your own folder
What: a chat can be tied to a folder picked in the Windows folder window. The app runs git itself (never through a shell) for looking, committing and putting aside, and only on files git lists as changed. It never pushes and never throws work away: "Put aside" is a git stash. The folder belongs to this PC and does not sync.
Why: developers work in projects they already have. Programs are never looked up inside the project folder, because a downloaded project could hold its own git.exe or claude.cmd. Before anything runs there, a Windows dialog asks whether you trust the project: its own Git settings and Claude Code hooks can start programs, and `claude --print` skips its own trust question.
Alternatives: a discard button (loses work), a full git client (much more to learn).

## 2026-12-30 Six effort levels for every model
What: Very low, Low, Medium, High, Ultra and Max everywhere. Each becomes the nearest setting the model's API documents; where the model has fewer steps, or none, the level is also said in words in the instructions.
Why: the owner wanted one simple scale. APIs refuse levels a model does not know (OpenAI refuses minimal, none, xhigh or max depending on the model), so only low, medium and high go to OpenAI and Gemini 3.
Alternatives: a list per model (what it was, confusing), or greying out levels (still different for each model).

## 2026-12-30 Blur keeps three strengths
What: Blur is a slide bar that settles on Off, Light or Strong.
Why: Windows has no strengths in between for a see-through window. A bar that seemed smooth but did nothing in between would be fake.

## 2026-12-30 Every model on the PC runs in our own engine
What: models that Ollama downloaded are read from its folder and run in Stjarna's llama.cpp, fetched the first time one is used. The Ollama section in Settings is gone and no text names it. Ollama itself is only started for a kind of model our engine does not know.
Why: the owner does not want to depend on another program, and their split Qwen model failed there. Models that come in parts are hard-linked under the names llama.cpp expects, so nothing is copied.
Alternatives: fixing it with Ollama settings (still another program), or converting models (long, doubles the disk space).

## 2026-12-30 The website is built as plain files
What: `.github/workflows/site.yml` takes the app pages out of apps/web, builds with `output: "export"` and puts it on GitHub Pages. The share picture is drawn beforehand (`scripts/site/opengraph-image.png`). `scripts/site/check.mjs` opens every built page on a computer and a phone.
Why: Vercel is off until 2027-01-25, and the owner wants the original site back. One source, so the site and the app never drift apart.
Alternatives: the hand-made page in `site/` (the owner did not like it), Netlify (the owner said not to).

## 2026-12-30 One Windows ID, repaired at start
What: the app sets its Windows ID to `app.moonlightc.desktop`, the same as its Start menu shortcut. At start it gives older taskbar pins that ID, the current icon and the name Stjarna (`apps/desktop/src/shortcuts.mjs`).
Why: with different IDs Windows showed the name it remembered for MoonlightC.exe, on new pins too. The installer step that renamed pins only helped pins made before an update.
Alternatives: renaming MoonlightC.exe (breaks updates and links), or clearing the name Windows remembers (it can come back).

## 2026-12-30 Email by app password, in the PC app only
What: Orbit reads and sends mail over IMAP and SMTP from the app's own local server. The app password sits in the system keychain. The AI only gets reading tools, and only the person's Send button sends.
Why: works with nearly every provider today, without Google checking the app (weeks, maybe paid) and without mail passing through our server.
Alternatives: Gmail's API (needs that check), or a mail relay (costs money, sees people's mail). Outlook.com no longer takes passwords, so it is not offered.

## 2026-12-30 What an email said stays away from anything that acts
What: turns that read mail have no web, files or jobs, and later turns see a placeholder instead. Claude Code and the home PC never get mail. Web pictures, and diagrams with an address in them, load on a press.
Why: an email is written by a stranger and can hold orders for the AI. With no way out, it can't leak or do anything.
Alternatives: asking the model to ignore such orders (not dependable).

## 2026-12-30 The PC app signs in to Google by itself
What: a Google "Desktop app" client is baked in when the app is built, and Google returns to the app's local address.
Why: the website is off until 2027-01-25, and tokens should not pass through it.
Alternatives: waiting for the website.

## 2026-12-31 A busy screen is kept, not restarted
What: chats, the code assistant, Orbit and downloads are drawn into their own box at the top of the app. Leaving a screen takes the box off the page and keeps it while it is busy.
Why: the answer was lost because the screen that received it was thrown away. One mechanism covers every screen, and a kept chat keeps its own model, mode and permissions.
Alternatives: move the answer into a background store (every tool, approval and saving step would have to move too).
