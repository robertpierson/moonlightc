STATUS: BUILDING

## DD. Owner's request of 2026-12-31 (0.8.1, branch claude/keep-going)
"keep on going as long as i have my stjarna open", a live token counter, "deploy and update to my pc and the site automatically".
- [x] Busy screens stay alive when you leave them: `lib/keep-going.tsx` (`Kept`, `KeptHost`, `useKeepGoing`). Chats, code assistant, Orbit, model downloads.
- [x] The PC engine never lets go of a model in the middle of a reply (`engine.mjs` `rest`, `untilDone`)
- [x] Live counter: `lib/live-tokens.ts` counts every reply in `routeLocal`, `ui/token-counter.tsx` shows it (sidebar, Settings Models)
- [x] Issue 188 (Linux dark mode): the Linux app starts on Device, tested in CI against a stand-in portal (`e2e/linux-theme.spec.mjs`)
- [ ] PR, CI, installer, publish 0.8.1 (the owner's message is the OK), site, owner's PC

## CC. Owner's two lists of 2026-12-30, night (0.8.0). Plan in PLAN.md
- [x] New website: Home, Features, Download, Blog, Contact. No moon, Learn, Course or phone. PR 185, merged.
- [x] Blog with eight posts, sitemap, RSS. How an AI adds a post: `apps/web/content/blog/README.md`
- [x] Optional two minute tour in the app
- [x] Email in Orbit (PC app only, IMAP and SMTP), own calendars by link, business connectors, Google tools. PR 186 (branch claude/orbit-mail). Not tried with a real mailbox or Google account.
- [x] PR 186 and 187 merged, live pages checked. 187 also closes a hole where a sender's name could add someone to your answer.
- [x] 0.8.0 is a private draft on GitHub (built from e114271, with the old-name copy of the installer) and installed on the owner's PC. In the installed app the email part loads and a public Google calendar reads. No real mailbox tried.
- [ ] Publish 0.8.0: only when the owner says so. Then check the Download and Features pages after the site rebuilds.
- [ ] Next, not blocked: Claude Code without tools so it can help with email, the extension's side panel while the web app is down, more plugins, more for developers
- [x] Six YouTube videos with a local voice, captions, thumbnails, titles (`Videos\Stjarna` on the owner's PC, made by `apps/web/scripts/demo/youtube.mjs`). Uploading is the owner's, steps in OWNER_TODO. Then put each YouTube ID in the matching blog post (`video:`).
- [x] Read the blog posts once with `unslop`
Google sign-in in the PC app stays hidden until the repo has GOOGLE_DESKTOP_CLIENT_ID and GOOGLE_DESKTOP_CLIENT_SECRET (OWNER_TODO).

## BB. Owner's list of 2026-12-30, evening (0.7.8, branch claude/bring-chats, PR 184)
Website (old design, pastels, plain files): code pushed; `site.yml` builds it (dispatch on the branch only builds; merging to main publishes). Films: `scripts/demo/lessons.mjs` + `encode.mjs`, re-film after the changes below.
- [x] Local models without Ollama: Qwen4 abliterated fails. Cause: chats went through Ollama, which loads it with a 262144 context, and the model comes in two parts our engine couldn't list. Now every local model runs in our own engine (fetched the first time, `runHere` in lib/engine.ts). Checked with the real files: loads in 11 s, 10.5 tokens/s.
- [x] Effort: Ultra on top (xhigh = "Max", max = "Ultra"), each level cooler, moving aurora and animated words in Ultra, smaller bar, even meter icon instead of uneven bars
- [x] Remove the mode menu (presets) and Compare from the message box; a + menu instead of the clip (files, project, commands, Deep Research, tools, own modes)
- [x] Buttons look like iOS liquid glass at rest and change on hover
- [x] A ring next to Send: context window used, Compact, plan limits, money this month
- [x] Nothing in the top right (keys, light/dark, private)
- [x] No suggestions on an empty chat; "+ New" instead of "New session"
- [x] Typing dots in a bubble like Orbit instead of the three moons

# MoonlightC progress
- [x] Errors name no company and no longer suggest a random model ("Choose another model" opens the menu and retries)
- [x] A private chat with messages can't be turned into a saved one from the + menu
- [x] CI green, films redone, PR 184 merged, site live at robertpierson.github.io/stjarna, 0.7.8 on the owner's PC and published (2026-12-30, owner said "publish everything"). The earlier 0.7.x drafts are superseded.
- [x] Taskbar menu said MoonlightC: one Windows ID, old pins repaired at start (shortcuts.mjs). Not seen on the owner's PC yet, the pin was gone when 0.7.8 arrived (OWNER_TODO has the step).
- [ ] Next: more plugins, developer features, the extension's side panel while the web app is down

## Live problems (2026-12-29)
- [ ] Site down until Vercel unblocks the account (2027-01-25). It ran on Netlify for a few hours. The owner said not yet and to wait for Vercel, so the Netlify site is private (team login only) and nothing may be deployed there. On Jan 25: check moonlightc.vercel.app answers, then promote main.
- [ ] Before Jan 25: the owner's reenvision-test project is what passed the Vercel limit. Unfixed, it can trip it again (offer, ask first).
- [x] Agent permission levels: writing a file on the home PC asks first, and the model's label can't lower a step's risk. In Auto, commands that don't match the bad-word list still run without asking (by design of Auto).
- [x] N Owner 2026-12-29: Agent tab like Duet (sidebar with channels and tasks, bubbles, floating "working on" moon) and Clear window (the desktop shows through the PC app, look from the owner's reel). Merged (PR 174), CI green, 0.6.98 is on the owner's PC with Clear on and a private draft on GitHub. Owner says "publish 0.6.98" to release it. Never publish 0.6.96 or 0.6.97 (0.6.97 points at the Netlify address).
- [x] O Owner 2026-12-29: Clear showed no wallpaper on Silver (its backdrop covered it), needed a restart, looked stained white. 0.6.99: works on every theme, the switch swaps the window live, Windows blurs behind it like gel with no color (glass.mjs). On the owner's PC, app running in the tray, Clear is off until they flip the switch. The blur is not yet seen on a real PC. Private draft, waiting for "publish 0.6.99". Never publish 0.6.96 to 0.6.98.
- [x] P Owner 2026-12-29: several windows at once (Claude in one, a local model in the other). Ctrl+N, New session menu, chat menu, tray and taskbar. Merged (PR 176), CI green. Ships to the owner's PC inside 0.7.1.
- [x] Q Owner 2026-12-29: "too clunky, more like an Apple thing". 0.7.1, branch claude/apple-look: floating sidebar panel, title in the window bar, one switch for the tabs, quiet New session row, one row of controls in the message box, no lines or pill buttons on the start screen, soft text shadow. Merged (PR 177), CI green, on the owner's PC 2026-12-29 (app running, Clear on). Private draft, waiting for "publish 0.7.1".
- [ ] R Owner 2026-12-29: control how much blur. Blur Off / Light / Strong in Settings > Appearance > Clear window, in 0.7.1. Off and "this PC can't blur" proven on CI. Still to see on the owner's PC: does Light really blur, and is dragging smooth with it. If not, drop Light.
- [x] S Owner 2026-12-29: message box at the bottom of the start screen, lots of liquid glass motion, blur as a slider. 0.7.2 (`app/glass.css`, `components/glass.tsx`). Merged (PR 178), CI green, on the owner's PC inside 0.7.3.
- [x] T New name: **Stjarna** (owner decided 2026-12-29, say STYAR-na). 0.7.3, merged (PR 179), CI green, on the owner's PC 2026-12-29 23:51 with the same data folder. Asked whether to make a star logo. All visible text says Stjarna. Kept on purpose, or people lose data or updates: %APPDATA%/MoonlightC, MoonlightC.exe, installer file names, home folders (MoonlightC Projects, Storage, Extension), moonlightc:// links, repo, web address. Demo video and store pictures still show the old name.
- [x] U Owner 2026-12-30: new logo, pastel Norse sun colors, faster glass motion. 0.7.4. Owner picked the 3D spike star, in sun shades only (butter to peach on cream, option 6). Source picture: docs/brand/star.png. Still old: the demo video, its poster and the store pictures (public/demo, public/extension, extension/store). Merged (PR 180), CI green, on the owner's PC 2026-12-30 01:22.
- [x] V Owner 2026-12-30: the Agent tab is now Everything, like texting a CTO who is a friend. Pastel bubbles, typing dots, model picker, pictures and files, text back to answer. A job is planned, split between up to 4 helpers a round (3 at once), checked, and sent back up to 5 rounds (`lib/hub-worker.ts`). 0.7.4. Claude Code answers there only when picked, and changes files only on Auto, Bypass or after a plain yes to the plan it is waiting on (`job.approved`, cleared by a new answer, a stop or the end). Nothing is handed out before that yes. A home PC uses the stricter of its own setting and what was asked, and one too old to do that is refused. Not built: pictures reach the conversation but not background jobs. Merged (PR 180), CI green, on the owner's PC 2026-12-30 01:22.
- [x] W Owner 2026-12-30: GitHub repo renamed to robertpierson/stjarna. Old links and the installed app's update check forward (checked). Never create a new repo called moonlightc, that breaks the forwarding. moonlightc-mods keeps its name because installed apps read it.
- [x] X Owner 2026-12-30: 0.7.5, merged (PR 181), CI green. Third tab is **Orbit** (router with failover, own chats, compacting, calendar with time zones), Norse presets, 8 settings tabs, Private button, packs, every model told it is in Stjarna, Claude prompt caching, scan the PC for chat exports, effort in Orbit, clear menus, turning star, a second window on Shift click.
- [ ] Y Next, owner asked 2026-12-30, in this order: (1) DONE in 0.7.5: the PC app and the Chrome extension talk directly (extension-link.mjs). Still open: the side panel loads its chat from the site, which is down until Jan 25. (2) Website update, published to robertpierson.github.io/stjarna (never touch the existing robertpierson.github.io repo). (3) Real use for developers. (4) First run offers to bring chats over. (5) More plugins.
- [x] Z 0.7.6, branch claude/your-folder (on top of claude/site): a chat with Claude Code works in a folder the owner picks, shows branch and changes, commits, puts aside. `desktop/src/repo.mjs`, `components/chat/work-folder.tsx`, `lib/chat-folder.ts`. Local tests pass. Still to do: PR, CI, installer. Merged as PR 183 (all tests green), ships to the owner inside 0.7.7.
- [ ] AA 0.7.7, branch claude/bring-chats: one effort scale for every model (`core/src/thinking.ts`, `chat/thinking-select.tsx`), slide bars (`ui/slide-bar.tsx`), fresh taskbar icon (`desktop/src/shortcuts.mjs`), export files found in Downloads are offered (`lib/find-exports.ts`). Next: CI, installer, install on the owner PC and look at the taskbar pin.
- [x] Website for github.io, live 2026-12-30 (PR 182): `site/` (one static page), published by `.github/workflows/site.yml` to robertpierson.github.io/stjarna. When 0.7.5 is published the page picks up the new version by itself. Never touch the owner's repo robertpierson.github.io.

## Owner requests 2026-12-18 (big cleanup, see docs/PLAN.md for detail)
- [x] A Chat: moon loader, crescent instead of sparkle, Tools button gone (local models say "no web or tools"), + menu with New session / New folder / New code project, code projects and Compare inside chat, images in chat (make_image tool), Ctrl+1/2/3 + Ctrl+Shift+N, back-to-top, bigger text, per-tab last session
- [x] B Today: import picker, one-line list with times, Session/Agent/Several-models box, Automations button, mode tabs each with their own color (sidebar lists sessions, folders and code together, so no separate Everything tab)
- [x] C Settings: save bar Cancel/Save, high-contrast switches, General trimmed (no color mode/default model/web tools), Memory on/off in General, Usage/Memory/Files/What's new/Staff out of the list, Models & usage dashboard with real Claude 5h/weekly limits, Free first + logos, Tavily key in Connectors, 8 more connectors + icons + Reconnect + tool counts, /loop + /clear, fewer commands, Ask AI to make commands and modes, modes on/off switches, theme families with light+dark and fade, setups ordered by level with Balanced default, Private setup. delete-all asks password + 2FA code (or DELETE when signed out), ready plugin bundles, Auto model survey, Auto sync switch + Sync now + offline notice., PC storage "View only" switch (enforced in the desktop app). Relay was already on Account
- [x] D Model library: search at the top, then this PC, then "Picked for you" with what each is good at
- [x] E Agent: slim "Can use" strip, multi-step suggestions (tidy Downloads with OK first, receipts to CSV, research to a file, read my screen)
- [x] F Website: /news What's new articles (owner's style), staff panel stays at /admin (linked from Account for admins)
- [x] G Desktop: menu bar hidden (Alt shows it), uninstall opens /goodbye feedback page (not on updates/silent). Shipped in a desktop release
- [x] I Owner follow-up: Everything tab (All, Ctrl+4) with bulk actions and an agent that proposes renames/folders/trash for approval; new-model notices with Try it; desktop self-updater (published releases only, SHA-256 checked, Restart to update + Check for updates in General); Community redesign (GitHub-style tabs, kinds sidebar, Most added row, richer cards)
- [x] H Friends inside Community, Automations from Today, Studio opens on the gallery

- [x] J Owner 2026-12-22: Today renamed Inbox and rebuilt like Claude Duet (one thread, brief, Allow once before work, replies add tasks), Tasks view, All chats list removed, plain text tabs without icons. hub e2e 16/16, unit 370/370, full e2e 476 passed (voice flake). Sparkle/wand icons removed app-wide. Remote host scales video to the viewer screen. Desktop 0.6.85 published as latest (all platforms) and installed on the owner PC.
- [x] K (live on the website, PR 158; desktop 0.6.86 published 2026-12-24) Owner 2026-12-23: tabs renamed Chat, Cloud, Agent. Agent has Call and Video call (lib/listen.ts, hub/call.tsx) and can read web pages. Do NOT run next build on the owner PC: it ran out of memory on Dec 22 and crashed other apps. Build and test on GitHub (e2e runs in 4 shards). Remote lag, Dec 22 session: the "0 Mbps" readout is right (still screen, log shows 0 to 6), so bandwidth was not the limit; delay came from network jitter (buffer 55 to 340 ms). Compare again after a session on 0.6.85 or later.
- [x] L (live, PR 159) Owner 2026-12-24: the Chrome extension opens a chat in the side panel like Claude's (extension 0.6.87, `/panel`, see DECISIONS). Popup gone. One switch, off by default. The live zip was tested headless against the live site. Not tested: the owner's Chrome with a real model. New folder for the owner: Downloads/MoonlightC extension 0.6.87. Test note: Playwright loses mouse clicks in a tab that isn't in front, so submit the form there.
- [x] M (live, PR 160; owner's PC on 0.6.88; desktop 0.6.88 is a private draft) Owner 2026-12-24: PC models (Claude Code) in the side panel with browser tools, blue edge and pointer, tab group, new Claude models by themselves, PC app and extension update themselves (0.6.88). See DECISIONS. Real Claude Code used the tools with a pretend page. Not tested: the owner's signed-in side panel with their PC, end to end. Their Chrome (Profile 5) loads the extension from Downloads/moonlightc-chrome-extension (2), now a link to ~/MoonlightC Extension, which the PC app keeps current.

## Phases (SPEC §14)
- [x] 0 Setup: prerequisites, GitHub repo, Supabase project, Vercel project, monorepo scaffold, CI — gate: `pnpm build` green, empty app live at moonlightc.vercel.app
- [ ] 1 Accounts and metrics: sign-in methods, identity linking, onboarding, profiles, PostHog, /admin, privacy, terms
- [ ] 2 Chat core: provider registry, key vault, model picker, streaming/stop, chats, projects, attachments, artifacts, memory, modes, compare, search
- [x] 3 Marketing site, download page, PWA (built on branch phase-2-chat; ships to prod with Phase 1+2)
- [x] 4 Desktop app (on branch; SQLite+sync waits for Supabase): Electron, offline SQLite + sync, Ollama manager, Model Store, terminals, My AI Projects, tray/hotkey, CI release builds
- [~] 5 Devices and remote control (§8 safety): built (devices, approval, Realtime relay, screen/control/terminal/files/local-model chat, aal2-only channels, overlay, panic, timeout, audit); live phone↔PC check needs the owner's account with two-step sign-in
- [~] 6 Creative studio: images, video, audio, gallery
- [~] 7 Connections and automations: MCP client, GitHub, Google, Discord, Spotify, Notion, Slack, YouTube, custom MCP, subscriptions, scheduled agents, deep research
- [x] 8 Customization (on branch; drag/dock deferred): distros, themes/editor, layout, mods SDK and store
- [~] 9 Hardening (a11y: 0 axe violations; SECURITY.md; rest after Phases 1/5): security review, RLS audit, perf, a11y, docs, v1.0 release

## Owner requests (2026-10-13, do in this order; these come before blocked Phase 1 work)
- [x] R1 Remove Compare (owner doesn't want it)
- [x] R2 Mode menu: 3 main modes + "More options" (rest also reachable in Settings)
- [x] R3 Chat / Code switch at the top (Code is its own tab, like Claude)
- [x] R4 Full Settings screen like Claude's: General, Models & keys (all keys, masked), Auto model, Connectors, Local models (downloaded), Plugins, Appearance, Privacy & data, Shortcuts
- [x] R5 Auto model: picks a model per task type (everyday / coding / deep thinking / quick / images), mapped in Settings
- [x] R6 Claude plugins: install from GitHub (plugin.json / marketplace.json): skills, slash commands, MCP servers
- [x] R7 Marketing site: light, clean, lots of gradients; moon must not clash with the background
- [x] R8a File access in the desktop app: shared folders (native picker), list/search/read, write asks first, activity log
- [x] R8b Chrome extension: the AI can see and act in browser tabs you allow (local, no Supabase needed)
- [x] R9 Dark theme: dark blue with black accents (no light blue); light mode polished
- [x] R10 Profile (name, picture) + save your own themes
- [x] R11 Update the installed desktop app to match the web app; test copies run hidden
- [x] R12 Sidebar per tab: Chat shows chat things only; Code shows code things (terminal, Projects renamed from My AI Projects); visibly different Code sidebar
- [x] R13 Recent chats only in sidebar; older in "All chats" (click to open)
- [x] R14 Memory and settings-like items move into Settings
- [x] R15 Projects like Claude: folders grouping chats, with instructions, files, connectors and skills per project; code projects in folders too
- [x] R16 Code permission modes: Ask, Auto-accept edits, Plan, Bypass (warning)
- [x] R17 Cowork tab (Chat | Cowork | Code): files, screen and browser tabs with permissions
- [x] R18 Settings > Usage: tokens and cost per model, OpenRouter credits and limits
- [x] R19 Rebuild + install desktop so it matches
- [x] R8c (needs Supabase, Phase 5) remote control from another device
- [x] R20 Same colors in every tab (Code sidebar back to normal)
- [x] R21 Toggle buttons show selected immediately (even while hovered)
- [x] R22 Code: a project is a group of chats; chats saved (same model as Chat and Cowork)
- [x] R23 Plugins & mods catalog: featured row, then everything, searchable
- [x] R24 Settings > Usage: your plans first (what you pay), tokens, value at list prices
- [x] R25 Desktop: scan this PC for existing API keys (environment) and add them with one click
- [x] R26 Rebuild + install desktop app (0.5.0 installed silently on owner PC)
- [x] R27 Settings: Discord-style "unsaved changes — Reset / Save" bar; leaving with unsaved changes is blocked
- [x] R29 Fix: finishing onboarding looped back to step 1 (email link pointed at onboarding); already-onboarded people skip it
- [x] R28 Home PC: from any signed-in device, the AI works on your home PC's folders and code projects (with your approval)
- [x] R30 Final pass: verify sign-in, create account, key checks and every feature; web app, desktop app and Chrome extension all on the same version
- [x] R31 Remote: See screen from Cowork, full screen, leaving ends the session, smaller frames for busy screens
- [x] R32 Trusted mode on the PC (own devices skip Allow; logged; confirm dialog)
- [x] R33 Claude preselected instead of OpenRouter; OpenRouter is an option, not the pitch
- [x] R34 Model library back in the sidebar (desktop)
- [x] R35 Home PC local models usable in Chat on other devices (custom transport over the remote link; never synced)
- [x] R36 Key scan: fixed registry path bug; scans .env files and key formats; desktop offers found keys once
- [x] R37 Quick connect gallery: opens the company's key page and picks up the copied key (no pasting)
- [x] R38 Website: glossy navy palette, moon shading in navy
- [x] R39 GitHub sign-in: enabled by owner 2026-10-14; live button verified to reach GitHub with the right callback
- [x] R40 Readable selected/disabled buttons in dark mode (own "selected" colors); quick connect asks before opening a site
- [x] R41 Model menu in the message box; each company shows its main models (from the live list) + "Show all"; thinking level per company
- [x] R42 Models that fail with "not on your plan" / "not recognized" / "out of credit" are labeled; "Choose another model" button
- [x] R43 AI-written chat titles; Copy chat; Continue in a new chat (summary); Trash (30 days, restore, empty); no sideways scrolling in sidebars
- [x] R44 Remote screen (with sound on Windows, on/off + volume): live WebRTC video (Supabase channel for signaling, public STUN), picture fallback drawn flicker-free, zoom 100-300%, wheel and keyboard pass-through, clicks as screen fractions; screen capture only within 10 s of an allowed device asking
- [x] R45 Code tab: tabs on narrow screens, assistant + panel (hideable) on wide ones, project actions in a More menu, wrapping assistant header; rename/delete single code chats
- [x] R46 Code preview built in (public/preview-runtime.js: React + sucrase + tiny module loader, sandboxed srcdoc iframe; rebuild with scripts/build-preview-runtime.mjs); Sandpack removed (outside service was blocked on the owner's network)
- [x] R47 Trash button in the sidebar; Claude Code (desktop): the owner's installed `claude --print --output-format stream-json` is a model (Opus/Sonnet/Haiku 5.5) in Chat, Cowork and Code via lib/local-transport.ts; IPC only, clean env, stdin prompt, one CLI session per chat
- [x] R48 Sidebar shows 5 recent chats + See more; opening a chat no longer moves it to the top
- [x] R49 Staff panel (/admin, Settings > Staff for admins): right now (active people, PCs online, events/errors per hour), people list with search and per-person activity/devices/providers, errors grouped (app.error events: message, path, version only). staff_* SQL functions need admin + aal2. No keystroke logging or message content (declined).
- [x] R50 Remote game mode (held keys, mouse buttons, pointer-lock relative mouse, keyboard lock for Escape in full screen; input over the WebRTC data channel; held keys released when a session ends); fallback pictures smaller with two in flight
- [x] R51 Claude Code from other devices via the home PC ("claude" remote request, chat tier; models 'Claude Code · …' under Home PC; per-chat CLI session)
- [x] R52 Remote: lower delay (no jitter buffer, motion hint in game mode, 60 fps / 8 Mbps caps, host window never throttled), hi-fi stereo audio (no call filters), double Esc leaves game mode + full screen; raw relative mouse via SendInput (koffi) so games turn
- [x] R53 Model menu: company first, top 3 models + Show all; thinking Off for Gemini 2.5 Flash / OpenAI
- [x] R54 Other devices link to the home PC's AI models automatically (chat-only sessions: no prompt, no frame, no idle cut-off); remote control stays separate
- [x] R55 Separate Trash for Chat, Cowork and Code (code chats restorable into their project); Settings > Privacy > Empty all Trash
- [x] R56 Claude Code effort levels (--effort, here and via the home PC); AI access from own devices (chat/files/terminal) connects without the Allow prompt or frame, screen view/control still asks; remote-control and AI link use separate client ids; Home PC dropdown (Connect / Remote control); chat side panel in remote control
- [x] R57 Live sync: chats, settings and connections in the realtime publication; devices pull within ~0.3 s of a change elsewhere
- [x] R58 Unsent message text kept per chat; home PC shows Offline (no connect) when not seen for 3 min; home PC models only listed while connected
- [x] R59 (owner's list, 2026-10-16) Remote control picture-in-picture when leaving the tab (view-only, movable/resizable, control resumes on return)
- [x] R60 Sync web-search keys/settings across the account (searchKey not in SYNCED_KEYS; keys belong in Vault like connections)
- [x] R61 Done as account-level "Connect to my PCs without the code" (private.quick_access; can_use_device_channel accepts it). Was: "Remember this device" (not called risky): after one 2FA on a device, it can connect to the home PC without the code again; off by default; turn off without a code. Needs design: Supabase aal2 is per session, so use a device-bound credential stored in Vault + checked by a SECURITY DEFINER channel policy. Owner also wants any computer to connect without a code in emergencies: discuss risks before building
- [x] R62 Wake guide + MAC in Settings > Remote control. Was: Wake the home PC remotely (Wake-on-LAN needs an always-on device on the home network or a router with WoL; investigate options, owner steps likely)
- [x] R63 Adaptive theme (Settings > General > Follow the sun; lib/sun.ts): from the person's location, gets darker with the sun/moon cycle
- [x] R64 Allowed places for remote control (PC setting, off by default): IPs (with * wildcard) and countries; signed location notes from /api/attest (ATTEST_SECRET in Vercel), verified by the PC; blocked attempts listed with one-click Allow

## Investor round (2026-11-18, see docs/PLAN.md)
- [x] I1 Cool tungsten/cobalt palette, visible texture, every screen size
- [x] I2 Research loop: what AI apps lack -> docs/RESEARCH.md
- [x] I3 Simple chat commands
- [x] I4 Free course on the site (/course)
- [x] I5 Customization modes with live preview
- [~] I6 Build the top research items (done: memory meter + continue, monthly budget, Studio Improve prompt + Compare, Code Fix it; extension/desktop items wait for a release OK)
- [ ] I7 Bug sweep, investor polish, live

## Phase 0 tasks
- [x] Check prerequisites (node 22, pnpm 11, git, gh logged in as robertpierson; Vercel + Supabase via MCP)
- [x] Monorepo scaffold (pnpm + turbo, apps/web Next.js 16.4)
- [x] GitHub repo https://github.com/robertpierson/stjarna (public, MIT)
- [x] Vercel project `moonlightc` (team app-project21, root apps/web, git-connected; main = production)
- [x] Supabase project MoonlightC (ref znkusjdspjssmwohrbzl, us-east-2): migrations applied, advisors clean, auth URLs + manual linking set, owner email auto-admin (private list)
- [x] CI (GitHub Actions: typecheck, lint, test, build, Playwright) green
- [x] Gate verified: build green, https://moonlightc.vercel.app 200, Playwright desktop+mobile pass on prod

## Phase 2 tasks (LIVE in production since PR #1 merge)
- [x] Provider registry (packages/core): 11 providers + custom URL, live model lists, key validation, cost estimate
- [x] /api/models + /api/chat streaming proxy, SSRF guard, friendly errors
- [x] Chat UI: model picker (search, favorites), stream + Stop (partial kept), edit/resend, regenerate, branch, copy, read aloud, markdown/code/math/mermaid, search, pin, rename, export, delete; device-local storage
- [x] e2e: mock OpenAI-compatible provider (e2e/mock-openai.mjs); 10 tests pass desktop+mobile
- [x] Modes/personas (General, Coder, Writer, Researcher, Tutor, Private incognito) + custom
- [x] Attachments (images, PDFs, text/code files; drag-drop, paste)
- [x] Artifacts side panel (HTML/SVG/Mermaid live, edit, download)
- [x] Compare mode (2-4 models side by side)
- [x] Command palette (Ctrl/Cmd+K)
- [x] Tools: web search (Tavily/Exa/Brave BYOK), URL fetch
- [x] Voice typing (Whisper via OpenAI/Groq key, browser fallback); read aloud
- [x] Code interpreter (Pyodide in browser worker)
- [x] Deep Research mode
- [x] Azure OpenAI + AWS Bedrock providers (unit-tested with mocks; real-key check needs owner keys)
- [x] Projects (instructions + files) and opt-in Memory (save_memory tool, view/edit/delete/search) — on device
- [x] DB schema + RLS ready (supabase/migrations, PGlite tests 7/7)
- [ ] NEEDS SUPABASE: accounts sync, cloud key vault, cross-device chats, pgvector memory search

## Phase 3 (on branch phase-2-chat)
- [x] Home: WebGL moon hero (phase follows scroll), provider marquee, feature story (built features only), privacy/open source, download CTA, FAQ, footer
- [x] /download: OS+arch detection, builds from GitHub Releases (hourly cache), PWA install steps per browser
- [x] PWA: manifest, icons, service worker (offline shell), install button
- [x] /privacy, /terms (honest about current data flow; update when accounts/analytics land)
- [x] Gate: Lighthouse mobile home 92/100/96/100, download 92; Chrome installability errors = none on preview (desktop + Android emulation)
- Distros switcher section deferred to Phase 8 (distros don't exist yet; no fake UI)

## Phase 4 (desktop, on branch phase-2-chat) — see docs/PLAN.md
- [x] Electron shell runs the Next app as a local server (standalone build, NODE_PATH -> deps/.pnpm/node_modules)
- [x] Secure preload bridge; API origin/Host guard (src/proxy.ts)
- [x] Ollama manager (detect, one-click install, start/stop), Ollama provider (desktop only)
- [x] Model Store: catalog (sizes/licenses from registry), hardware verdicts, HF GGUF search, pull with pause/resume
- [x] Terminals (node-pty + xterm), CLI quick launch / install
- [x] My AI Projects (Claude Code, Codex, Gemini, Cursor, git, Ollama; approved folders only)
- [x] Keys in OS keychain (safeStorage), start at login, tray, Alt+Space quick ask, moonlightc:// protocol
- [x] Windows installer built + silently installed + verified on this PC (server 200, foreign origin 403)
- [x] Gate checks: one-click model download + local chat (e2e), Claude Code opens in terminal (e2e). Chat path is local-only (127.0.0.1 -> Ollama).
- [x] CI release builds: Windows x64/arm64, macOS arm64/x64 (ad-hoc signed), Linux AppImage/deb/rpm x64/arm64 -> DRAFT release v0.1.0
- [x] Detect LM Studio / llama.cpp servers (desktop)
- [ ] Desktop SQLite + sync (needs Supabase)

## Phase 5 (remote control)
- [x] Local AI computer use on this PC: native per-session approval, overlay frame + in-app banner, Ctrl+Alt+Shift+M panic, 15-min timeout, destructive-step confirmation, audit log + viewer; vision-capable models only (12 desktop e2e)
- [ ] BLOCKED on Supabase: device registry, pairing/approval, MFA, relay (Realtime + WebRTC), remote screen/terminal/files, remote local-model chat

## Phase 6 (studio, on branch)
- [x] Studio: image/video/voice via fal, OpenAI, Google, xAI, Replicate, ElevenLabs; live model lists (fal catalog, Replicate collections, provider /models)
- [x] Video via startVideo + polling (no function timeouts); video downloaded from provider URL in browser
- [x] Gallery on device (IndexedDB): remix, download, send image to chat; Supabase Storage mirror later
- [x] e2e with faked provider routes; unit tests for model listing
- [ ] Gate needs real fal key (owner) — see OWNER_TODO

## Phase 7 (connections, on branch)
- [x] MCP client: custom URL connectors, desktop local commands (native approval dialog + allowlist), per-tool ask/always/never, in-chat approval
- [x] GitHub connector via token: live stats dashboard + GitHub MCP (46 tools) — verified with real GitHub
- [x] OAuth framework (PKCE, signed state, refresh) + Google connector: Gmail search/read, Calendar list/create (asks first), Drive search; desktop sign-in via website + moonlightc:// link; e2e with fake Google. Needs owner's Google OAuth client (OWNER_TODO #2)
- [x] MCP OAuth sign-in (discovery + dynamic client registration + PKCE, browser-held state): one-click Notion, Linear, Jira & Confluence, Asana, Sentry, Canva, Vercel, Supabase (start step verified against the real servers)
- [x] X (Twitter) bring-your-own bearer token: search recent posts (token checked live)
- [x] One-click MCP gallery extended: Zapier, monday.com, Airtable, Cloudflare, Webflow, Wix, PostHog, Intercom, Stripe, Square
- [x] YouTube (via the Google connector): search, my subscriptions, my playlists
- [x] Spotify (now playing, search, play/pause, playlists), Slack (channels, read, search, send with approval), Discord (servers): built and tested with fakes; appear once owner adds app credentials (OWNER_TODO #3)
- [x] Desktop automations: scheduled prompts on this computer (tray), run history, notifications, continue in chat
- [x] Subscriptions hub: consented Gmail receipt scan (sender/subject/date/snippet only) -> user's model extracts recurring charges; monthly totals per currency; renewal reminders (in-app + desktop notifications); manage links; manual add. Never pays or cancels.
- [ ] Cloud scheduled agents (pg_cron): need Supabase

## Phase 8 (customization, on branch)
- [x] Distros: Moon, Studio, Forge, Command, Offline + save/export/import/share link (validated, asks before applying)
- [x] Themes: Moonlight, Silver, Graphite, Midnight, Paper, High contrast; editor (8 tokens, roundness, wallpaper + tint)
- [x] Layout: hide sections, sidebar left/right, compact, big input; rebindable shortcuts (palette, new chat)
- [x] Mods: packages/mods-sdk, Mod Store (registry https://github.com/robertpierson/moonlightc-mods), permission review, sandboxed tools/panels, commands, modes, themes; docs/MODDING.md; example Unit Converter
- [x] README with screenshots, CONTRIBUTING, issue templates
- [x] Gate (local): switching distros restyles the app; installing the example mod adds a working tool (e2e)
- [ ] Drag/dock/undock panels (deferred: no panel system worth docking yet)

## Code workspace (SPEC §6, live)
- [x] Describe an app -> AI edits files via write_files/delete_files (browser-executed), live Sandpack preview, Monaco editor, diff + undo per change, zip download, push to a new private GitHub repo + Deploy on Vercel link, Save to folder (desktop). Projects in IndexedDB.

## Owner steps completed
- 2026-10-14: Owner confirmed remote control from Chromebook works end to end (0.6.0).
(none yet)

## Parked by the owner (2026-10-22, "some other day"): ask before starting any of these
Current version everywhere: 0.6.34 (desktop installed, web live, extension zip). Remote control: live video works
(normal rights), Shortcuts menu, Shift/Ctrl/Alt holds, Power menu (Sleep/Restart/Shut down; Lock removed).
1. Done 2026-10-22: admin mode is off (task gone, PromptOnSecureDesktop=1, normal startup entry back).
2. **"Stop the popup" switch (owner decision):** ConsentPromptBehaviorAdmin=0 so admin-approval boxes never appear
   (avoids getting stuck remotely). Lowers protection against malware; ~10 min to build. Explained, not built.
3. **Top-level background service** (like TeamViewer/Chrome Remote Desktop) to see/answer the sign-in screen and UAC/PIN
   boxes remotely: ~1-2 days + 2-3 owner-at-PC tests, secure screens choppier at first; security risk (account takeover
   = full PC control; owner turned off the authenticator requirement). Owner said not worth it for now.
4. Done 2026-10-23: TURN relay live (owner key in Vercel env; others add theirs in Settings > Account).
5. **Watch-only screen sharing from any browser** (no app; phones can't share their screen): offered, not chosen.
7. Self-test harness exists (`MoonlightC.exe --selftest` -> selftest-result.json) for screen-capture problems.

## Known issues
- Claude Code CLI default model (Fable) needs usage credits on the owner's plan; the panel defaults to Sonnet.
- Screenshot/Lighthouse servers: use PORT=3100 so Playwright's reuseExistingServer never picks up a stale build on 3000.
- Vercel previews are SSO-protected; tests send x-vercel-protection-bypass (secret in .env.local and GitHub secret VERCEL_AUTOMATION_BYPASS_SECRET).
- Vercel MCP returns 403/404 for this team; use Vercel CLI (logged in as robertpierson196-1427). In Git Bash prefix `vercel api` with MSYS_NO_PATHCONV=1.
- No Docker, so no local Supabase stack; test against the hosted project.
- A hard crash can still lose the last ~30 s of cookie changes (sign-in refresh). Cookie flush hooks break relaunch (CI bisect 2026-10-14); revisit with a different approach if it bites.
- Owner asked (2026-10-13): never move the mouse/keyboard or show windows on their PC. Locally run desktop e2e with `--grep-invert "computer use|remote control"`; those run in CI. Update desktop: `MoonlightC.exe --quit`, then installer `/S`, then `MoonlightC.exe --hidden`.

## Notes (last 10)
2026-12-08: owner: Claude Code's dev server opened in Edge. Built in-app live preview: Claude Code runs with BROWSER=none plus an appended system prompt (never open a browser, print the localhost address); the first localhost address in its output or tool results opens a preview panel (localhost only, waits for the server, reload, desktop/tablet/phone widths, open-in-browser on request); /preview <port>; terminal dev servers offer Preview. Unit + e2e green. Desktop 0.6.71 built as a draft, waiting on owner OK.
2026-12-08: owner: code projects made on the Chromebook didn't reach the PC (they lived only in IndexedDB). Added code_projects table (owner-only RLS, server-stamped updated_at, realtime) and syncCode in code-store.ts, run from startSync: pull newer, push changed, carry deletions; undo history dropped only for >6 MB projects. Unit + RLS (18/18) green. Desktop 0.6.72 (includes 0.6.71) tagged as draft. 2026-12-09: owner asked to have it on their PC: installed 0.6.72 silently from the draft (PC had 0.6.62), app restarted hidden, server 200. Public release still waits on owner OK.
2026-12-12: owner: Code preview showed the starter page; Claude Code had edited files elsewhere (cwd = home). Each Code project now gets ~/MoonlightC Projects/<name>-<id8>: write files, run Claude Code there with a template note, read back as a change (code-folder.mjs, path checks follow links, stale files to Recycle Bin). PC storage hard cap 100 GB. Anti-framing/nosniff/referrer headers. Checked: Vercel and Supabase already negotiate hybrid post-quantum TLS (X25519MLKEM768) with Chromium/Electron 44. Desktop 0.6.73 installed on owner PC.
2026-12-13: owner: storage like a real cloud drive, in Cowork, post-quantum secure. Cowork > Storage page on every device (PC: switch + limit; others: auto-opens the sharing PC; empty state with download). storage-crypto.ts: fresh ML-KEM-768 + X25519 handshake per session, HKDF, AES-256-GCM both ways, replay counters; PC refuses unsealed storage requests. Unit 139/139, real-browser 60 MB direct link byte-exact. Desktop 0.6.74 installed on owner PC (Dec 13). Storage e2e 4/4 on prod.
2026-12-13: owner's BlackJack project still showed the starter page (old Claude Code run wrote to ~/buckshot-blackjack). Added Code > New project > Start from a folder (projectFromFiles: strips folder name, skips deps/binaries, guesses react vs page). e2e 6/6 code.spec; owner's real game rendered in the preview. Desktop 0.6.75 installed on owner PC. CI extension.spec flaked once (browser closed), passed on rerun.
2026-12-13: owner's BlackJack project (ccda67c9) switched to the real game in the account (static, /index.html md5 0a498ba8..., history entry, updatedAt bumped so devices pull it). Owner reported black flicker in MoonlightC and Claude desktop: no GPU resets in event log, app idle, no sync loop (account rows unchanged since 12-09), preview renders fine in browser repro; overlays running (Wallpaper Engine, TranslucentTB, NVIDIA Overlay, Razer Cortex, SignalRGB, f.lux) are the likely cause. Asked owner to test with them paused. Overlays didn't help (flicker in Claude desktop too). With owner's OK (2026-12-14) set HKLM\SOFTWARE\Microsoft\Windows\Dwm OverlayTestMode=5 (disables MPO, NVIDIA's flicker fix; needs restart). Undo: reg delete HKLM\SOFTWARE\Microsoft\Windows\Dwm /v OverlayTestMode /f (admin) + restart. Owner confirmed flicker gone.
2026-11-19: owner said publish everything: desktop v0.6.70 published (4 builds green, all downloads 200). Community library (creations + maker with live preview + Try/Add/Report) and Friends (username requests, block, live DMs, Ask AI) built; DB rules tested in SQL as two real users inside a rolled-back transaction (strangers see nothing, block stops sends, no fake installs). limits.spec budget test is flaky only under full-suite load.
2026-11-19: PC storage built (owner idea): desktop storage.mjs (one folder, no running), web pc-storage link (direct WebRTC, channel fallback ≤25 MB), Settings > PC storage, "Open storage" on the computer page; devices.storage_on column applied. Unit (desktop 7, web 131), real-browser WebRTC round trip (60 MB byte-exact), screenshots, e2e green. Needs desktop 0.6.70; waiting on owner OK to publish.
2026-11-18: owner asked for more themes + a Discord-style showcase. Added 12 themes (18 total; all AA-checked), a big sticky showcase in Appearance > Theme that shows a pointed/focused theme before you pick it, and an All/Light/Dark filter. e2e customize + a11y green.
2026-11-18: owner said publish; desktop v0.6.69 published as latest (all 4 CI builds green after pinning Linux x64 to ubuntu-24.04; extension zip attached; latest/download links 200). Draft v0.6.68 left unpublished.
2026-11-18: round-2 research (docs/RESEARCH-2.md); added Auto label (task + model), Ask about this (quote selected answer text), connector Check button, 12 ready-made modes, React projects deploy on Vercel (root page + vercel.json), What's new on home + Settings, chat width, first-run free hint; new settings sync. Full e2e 197 pass + fixes; production checks (screens/course/home) pass.
2026-11-18: course live at /course (7 parts, 23 lessons); Appearance levels Simple/More/Full control with live previews, fonts, text size, plain messages, calm motion; memory meter + monthly budget; Studio Improve prompt + Compare models; Code Fix it (preview errors via CORS runtime). All pushed; e2e for each.
2026-11-18: investor round: cool tungsten/cobalt site palette + grain/brushed panels + tabbed home sections (live); every-screen-size e2e (8 sizes x 8 pages); /commands with a / menu and Settings > Commands (e2e); Next.js 16.4.2 -> 16.4.6 (build refused the vulnerable version); research of AI-app gaps in docs/RESEARCH.md.
2026-11-12: published desktop v0.6.67 as latest (4 CI builds green, extension zip reattached, latest/download links 200). Drafts v0.6.66, v0.6.63, v0.1.0 left unpublished (delete only with owner OK).
2026-11-12: Free has two modes in Models and keys: Every free model (default) or Only the ones I pick (checklist per key). Unit 116 + e2e 35 pass; screenshot checked. Desktop 0.6.67 (0.6.66 left as an unpublished draft, superseded).
2026-11-12: Free now works like FreeLLMAPI inside the app: every chat model per free company (up to 12 each), new companies NVIDIA, Z.ai (flash), Ollama Cloud, SEA-LION, LongCat, and models at their limit rest (Retry-After / 10 min / 1 day) so the next message skips them. Unit 151 pass, e2e free+chat+a11y 34 pass. Desktop 0.6.66.
2026-11-12: published desktop v0.6.65 as latest at the owner's request (Free in the app; PC-side remote speed). All 4 CI builds green; extension zip (unchanged) reattached; latest/download links return 200. Owner installs it themselves; their running app was not touched.
2026-11-12: owner asked to use Free on their PC now. Pushed 4 waiting rounds (live on site + web app, /models shows Start for free). Desktop 0.6.65 tagged; CI building installers (Free + remote speed for the PC side).
- 2026-11-11: Free model pool (FreeLLMAPI idea): core free flags + Cerebras + fallbackModel, Free in model menu, In Free switch, Start free in Models and keys, answers name the model. 13 core unit tests + 2 e2e (429 failover) pass; full desktop e2e 86/86 after one flaky a11y rerun. Website: Free, remote abilities and rules, code workspace, extension ideas, which-download guide. Not pushed: waiting for owner's yes.
- 2026-11-10: site quality pass after a full audit (every page, desktop + phone): footer wordmark fits, company logos on Models, duplicate lesson videos removed, lessons and screenshots re-filmed larger (960x600 @2x), fingerprinted image imports, sitemap + robots, a11y tests on 6 pages + lesson player test (46 pass). Not pushed: waiting for owner's yes.
2026-12-14: owner (phone screenshot): Claude Code steps from another device ran together unreadably. Phone side now puts each step on its own line (home-pc.ts); steps show the command's plain description and file names instead of raw commands/full paths (claude-code.ts, needs next PC app update); long inline code wraps. Owner retracted "publish" mid-message: still not published.
2026-12-16: owner: taskbar hover preview showed a zoomed moon corner. The window was minimized and Windows drew our 512 px window icon at real size; windowIcon() now gives 48 px (checked on hidden windows: 512x512 before, 48x48 after). Tagged v0.6.76 (draft). Install on the owner PC when they say "update the pc".
2026-12-16: owner: resizable panels like Claude, full screen, more for developers. ui/resizer.tsx (drag handle that sets --size-<name>, saved per device), code/stage.tsx (full screen + screen sizes), preview-pane.tsx (console), code-panel.tsx (search, new/rename/delete, history), project-terminal.tsx (PC app: terminal in the project folder, two-way sync every 2 s via mergeFolder). The PC app was refusing full screen and pointer lock; allowed now. UTF-16 files from PowerShell are read as text. Web e2e 220 passed. Tagged v0.6.77 (draft), not installed or published.
2026-12-16: owner's Claude Code was signed out (the CLI failed to refresh its login on 2026-12-15 and cleared it). Signed in again through their browser, CLI updated 2.1.300 to 2.1.348, real Sonnet 5.5 answered in a hidden PC app. New: the chat shows Sign in when Claude Code is signed out (claude:signIn runs `claude auth login`, then the message is resent). Unit 149 + PC app e2e pass. Tagged v0.6.78 (draft). Installed on the owner PC 2026-12-18 (clean quit, silent install, started hidden).
2026-12-18: owner wants MoonlightC in the terminal like claude. New `moonlightc` command (desktop/src/cli.mjs, run by the app's own exe in node mode via a .cmd in %LOCALAPPDATA%\Microsoft\WindowsApps, already on PATH). It asks the running app over 127.0.0.1 with a secret in userData/cli.json (cli-host.mjs); the window answers with the same models, keys and Claude Code (web lib/cli-host.ts). Starts the app hidden if needed. E2E: real CLI against a hidden app with a fake signed-in Claude Code; 403 without the secret. Desktop 0.6.79 also carries the three-tab redesign (Chat/Agent/Hub) merged from the cloud session.
2026-12-18: owner wants a Duet-like tab (Anthropic's Claude Duet = proactive agent that works your backlog and asks before acting). Hub now has Work on my list (lib/hub-worker.ts): runs each open task through the chat pipeline in the background (never Claude Code or home PC), keeps the result on the task, toast + system notice when done, Stop, Try again, Continue in chat. Hub e2e 12/12 (desktop + mobile). Desktop 0.6.80.
2026-12-18: installed 0.6.80 on the owner PC (no remote session live; clean quit, silent install, tray). Checked there: `moonlightc --models` lists the owner's models; `moonlightc -m sonnet` answered through real Claude Code (Sonnet 5.5).
2026-12-18: merged 62 commits from parallel sessions (share/kits/class work) into Everything/updater/Community batch; full suite 254 pass, fixed 4 renamed-test failures; live Community + Friends pass on moonlightc.vercel.app. Desktop 0.6.81 draft built by CI (v0.6.81 tag), unpublished; mac job re-run after a runner cancel.
2026-12-18: installed 0.6.81 on the owner PC (no remote session live; hash checked, clean quit, silent install, relaunched hidden; app serves /app 200). All 0.6.81 installers built (mac re-run ok).
2026-12-19: owner said publish: v0.6.83 published as latest (first published since 0.6.69; self-updater now reaches everyone). Installed 0.6.83 on owner PC (hash ok, remote on, keep-running on, AC sleep never). Known issue: CI desktop.spec.mjs has 7 stale nav steps (Files moved out of Settings nav, Code to palette) and title-bar-color flake; fix next.
2026-12-21: remote lag on owner's Chromebook. Viewer now logs speed to PC audit every 20 s. Numbers: 56 fps 1080p, NVENC 5 ms, decode 3 ms, RTT 40 ms, jitter buffer 73 ms (A/V lip sync). Fix shipped on web: audio in own msid group (unsyncAudio). Smooth video toggle opt-in (smooth-by-default caused ~500 ms once). Next (desktop release): scale stream to viewer screen size (viewer 1366x768). Not verified yet: owner hadn't reloaded at 22:16.
