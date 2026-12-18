# Plan: big cleanup round (owner feedback 2026-12-18)

Owner left a long list with screenshots and said "dont ask any more questions". Work top to bottom, commit per item,
tick in PROGRESS.md (section "Owner requests 2026-12-18").

## A. Chat (what you see most)
- A1 Moon loading animation while waiting for the first words, for every model (Claude Code, OpenRouter, Ollama...).
- A2 Replace the sparkle icons on empty screens with a moon. Better, calmer icons; bypass-permissions badge not red.
- A3 Remove the Tools button: tools are always on. Local/offline models show a small "no tools" note.
- A4 "+" in the sidebar opens New session / New folder. Folders (old Projects) live in the chat sidebar.
  Rename "New chat" to "New session". Remove the Projects tab.
- A5 Code is part of chat (no Code nav item). A session shows code steps (checkmarks) when it codes.
- A6 Compare moves into the composer ("Ask several models"), revamped: pick the best answer and continue. No nav item.
- A7 Images in chat: ask for a picture and get it inline.
- A8 Keys: Ctrl+1/2/3 switch tabs, Ctrl+Shift+O new session, Ctrl+Shift+N new folder.
- A9 Scroll-to-top arrow. Bigger text and wider content; fit vertical monitors.
- A10 Switching tabs keeps what you were doing.

## B. Hub becomes "Today"
- B1 Rename Hub to Today (daily briefing). No raw "recent chats" list; instead "Bring in a session or folder" picker.
- B2 List: one input, no date box (the AI reads "tomorrow 5pm" from the text). Make-style area instead of cards.
- B3 Sidebar "Everything" list: sessions, agent tasks and folders together.
- B4 Chat, Agent and Today each look distinct (own header, accent and layout).

## C. Settings
- C1 Discord-style sticky "Cancel / Save changes" bar everywhere. Toggle switches with clear on/off contrast.
- C2 Remove from Settings: What's new, Staff (moves to website), Files (already in Agent), light/dark in General,
  the duplicate default model, duplicate empty-trash. Memory goes into General as one on/off.
- C3 Delete all my data: needs password and two-step code.
- C4 One "Models & usage" page: keys + usage + subscriptions. Dashboard: tokens used, API-equal $ cost, Claude Code
  5-hour and weekly limits read from your real account. No manual price entry.
- C5 Rename the "Free" route to a ladder (cheapest first, up to your best plan incl. Claude Code). Logos, no bloat.
  Explain Refresh (fetch new models) and Restart (restart local engine).
- C6 Web search (Tavily) moves to Connectors. Connectors: logos, reconnect, per-tool on/off, more connectors.
- C7 Plugins & mods: no "Shawn's kit". Ready bundles (Coding, Writing, Video editing, Research). Fewer tabs.
- C8 Commands: drop the ones the AI does when asked; add /loop and Claude Code commands; "Ask AI to make" for
  commands and modes; no fake example cards. Modes: plain on/off.
- C9 Auto model: short survey that sets your defaults.
- C10 Account: show the relay; auto-sync on/off, Sync now, offline notice.
- C11 Appearance: smooth light/dark fade, every theme has light and dark, setups ordered simple to full with a
  balanced default, no confusing "Offline" setup wording, try-toast out of the way.
- C12 PC storage: keep, add options not in Agent.

## D. Model library: Hugging Face search at the top; "About the models" overviews above the store.
## E. Agent: simpler connect strip, better suggestions, moon icon.
## F. Website: What's new as short articles (owner's writing style), staff panel on the site.
## G. Desktop: hide File/Edit/View/Window (Alt shows it); uninstall offers export and opens a feedback page.
## H. Studio/Automations/Friends: images in chat (A7), Automations into Today as repeating tasks, Friends inside Community.
