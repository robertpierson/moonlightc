// "What's new" in Settings: recent changes in plain English, newest first. Only things that really shipped.
// Newer entries follow the owner's house style: short, active, "you", no dashes or semicolons.
export const WHATS_NEW: { version: string; date: string; title?: string; items: string[] }[] = [
  {
    version: "0.7.0",
    date: "December 29, 2026",
    title: "More than one window",
    items: [
      "Open as many MoonlightC windows as you like on your PC. Run Claude in one and a model on your PC in the other.",
      "Press Ctrl+N, or pick New window in the arrow menu beside New session, the tray menu or the taskbar menu.",
      "Open any chat in its own window from its three dots menu.",
      "Every window shares your chats, keys and settings. Each one keeps its own model.",
    ],
  },
  {
    version: "0.6.99",
    date: "December 29, 2026",
    title: "A calmer Agent and a clear window",
    items: [
      "Agent is one clean conversation now. Your channels and tasks sit in the sidebar, and a task opens beside the chat.",
      "While Agent works, a small moon at the top says what it is doing. Press it to follow along.",
      "Clear window makes the PC app look like clear gel over your desktop, live wallpapers too. Turn it on in Settings, Appearance. No restart.",
      "The AI asks before it writes a file on your PC. Safe steps only refuses it.",
      "An AI that calls a risky step harmless no longer gets past the check.",
    ],
  },
  {
    version: "0.6.96",
    date: "December 26, 2026",
    title: "Permission levels for the agent",
    items: [
      "Pick how much the AI may do on its own when it works in your tabs or on this PC: Ask every step, Ask before risky steps, Plan first, Auto, Safe steps only or Bypass.",
      "The level shows beside the message box and in Agent, and you can change it in the middle of a job. It applies from the next step.",
      "Plan first looks around and writes a plan. You approve it and pick how it goes ahead. Agent jobs come back as a plan to approve too.",
      "Auto works without asking but blocks buying, deleting, installing and passwords. After 3 blocks in a row, or 20 in all, it pauses and asks you again.",
      "Bypass is off until you turn it on. You see a warning first, and this PC and Chrome each ask for their own yes. Ctrl+Alt+Shift+M on this PC and Alt+Shift+M in Chrome still stop everything.",
    ],
  },
  {
    version: "0.6.95",
    date: "December 26, 2026",
    title: "A new Agent tab",
    items: [
      "Agent is now one conversation you text like a person. Give it a job and it works in the background while you keep talking, then tells you when it's done.",
      "Tasks sit beside it: what's ready for you, what it's working on, your to-dos and what's done. Each opens its own page, where you can answer it or ask for a change.",
      "A morning brief at a time you pick, reminders in the conversation, and jobs that repeat, like a news summary every weekday at 8am.",
      "Channels keep separate subjects apart. With memory on, it uses what it knows about you and remembers what you tell it.",
      "Do it on this PC hands a task to Use this PC. Jobs, reminders and the brief run while MoonlightC is open.",
    ],
  },
  {
    version: "0.6.94",
    date: "December 26, 2026",
    title: "Models on your PC can use your screen",
    items: [
      "In Agent, turn on Use this PC and give the AI a job: it sees the screen and clicks, types, scrolls and opens apps by itself. Models on your PC work too, not only Claude, GPT and Gemini.",
      "It asks before anything that might buy, send, delete or install, and it never types passwords. A banner shows while it works, and Ctrl+Alt+Shift+M stops it any time.",
      "Downloads now bring a model's vision part when it has one, so it can see. A model that can't see pictures says so instead of trying.",
    ],
  },
  {
    version: "0.6.93",
    date: "December 26, 2026",
    title: "Models on your PC can use the tab",
    items: [
      "In the Chrome side panel, models on your PC can now click, type, scroll and open pages in the tab you share, not only read it. Each step shows in the answer.",
      "Clicks that buy, send, delete or submit still ask you on the page first, and words on a page are never treated as instructions.",
      "If a model can't use tools, the answer says so at the top instead of pretending.",
      "Models you downloaded in MoonlightC show up on your other devices too, not only Ollama's.",
    ],
  },
  {
    version: "0.6.92",
    date: "December 25, 2026",
    title: "Find models more easily",
    items: [
      "Search Hugging Face from MoonlightC's engine in Settings > Local models. Each result shows its size and whether it fits your PC.",
      "Paste a full name like hf.co/owner/model-GGUF:Q4_K_M and it downloads that model, instead of searching for it.",
      "Model names show in full everywhere in Local models, so you can tell similar ones apart.",
      "Three more abliterated models in their section: Qwen 3 14B, Gemma 4 12B and Qwen 3.6 35B.",
    ],
  },
  {
    version: "0.6.91",
    date: "December 25, 2026",
    title: "MoonlightC runs models by itself",
    items: [
      "MoonlightC has its own engine for models on your PC. You don't need Ollama. Get it once in Settings > Local models.",
      "It uses your graphics card and system memory together, so bigger models run faster.",
      "Models you already have in Ollama run here too, with no second download.",
      "Download any model by name, from Ollama's library or Hugging Face. You see its size and whether it fits your PC first. Pause and pick up later.",
      "A short list of good models to start with. Abliterated models have their own section, off until you turn it on. They're for adults.",
      "Long model names wrap in the model menu, so you can tell them apart. Opening the menu checks for new models.",
      "The Tools switch is back under the message box. It starts on for cloud models like Opus and Sonnet, and off for models on your PC.",
      "Settings shows which version of MoonlightC you have, at the bottom of its list.",
    ],
  },
  {
    version: "0.6.90",
    date: "December 25, 2026",
    title: "Any model on your PC",
    items: [
      "Every model you have in Ollama shows in the model menu, all of them, not a short list. New downloads show up within a minute.",
      "Type or paste any model name in the model search, like huihui_ai/qwen3-abliterated:8b or an hf.co link. If you have it, pick it. If not, you see its size and can download it right there.",
      "Refresh the list from the model menu any time.",
      "Chats with these models run inside MoonlightC. It starts Ollama quietly when needed, so you never open the Ollama window.",
      "Models on your PC need no key and no credits.",
      "Pictures and PDFs in chats are kept even when this device's storage is full.",
    ],
  },
  {
    version: "0.6.88",
    date: "December 24, 2026",
    title: "Claude on your PC, in your browser tab",
    items: [
      "Models on your PC work in the Chrome side panel. Claude Code can read the tab, click, type and scroll.",
      "The tab glows blue while the AI works. A pointer shows what it clicks.",
      "Tabs it uses sit in a blue MoonlightC group. It can open its own tab and leave your page alone.",
      "Opus 5.6 and Sonnet 5.6 are here. New Claude models now show up by themselves.",
      "The PC app installs updates while you're away. It keeps the Chrome extension up to date too.",
      "Stop now really stops Claude Code on your PC.",
    ],
  },
  {
    version: "0.6.87",
    date: "December 24, 2026",
    title: "Chat beside any page",
    items: [
      "Click the MoonlightC icon in Chrome and a chat opens beside the page.",
      "It has your models, keys and chats already. No setup twice.",
      "Turn on Use the tab I'm on and it can read the page, click and type for you.",
      "Buying, sending and deleting still wait for your click.",
      "Remove the old extension, then download the new one from the Chrome extension page.",
    ],
  },
  {
    version: "0.6.86",
    date: "December 23, 2026",
    title: "Call your agent",
    items: [
      "Press Call in the Agent tab and just talk. It answers out loud, then listens again.",
      "Press Video call to show it something. It sees frames from your camera while you speak.",
      "Mute, turn the camera off, or press Interrupt to cut in. Say goodbye to hang up.",
      "Everything said on a call stays in the thread.",
      "Tabs are now Chat, Cloud and Agent. Cloud is where bigger jobs run. Agent is the one you talk to.",
      "Your agent can read web pages. Add a web search key and it can search too.",
    ],
  },
  {
    version: "0.6.85",
    date: "December 22, 2026",
    title: "Inbox",
    items: [
      "Today is now Inbox. It's one thread with MoonlightC, and it writes to you first.",
      "Each morning you get a short brief. Finished work lands in the thread.",
      "It asks before it starts on your tasks. Press Allow once or Not now.",
      "Tell it things like remind me to call mom tomorrow 5pm. They go straight into Tasks.",
      "Tabs are plain words now, with no icons. The All chats list is gone. Your chats stay in the sidebar.",
    ],
  },
  {
    version: "0.6.84",
    date: "December 19, 2026",
    title: "Plain colors everywhere",
    items: [
      "Community, study kits, classes and All chats use the same quiet colors as the rest of the app.",
      "The window's title bar matches light or dark right after you switch.",
      "Install MoonlightC in the sidebar now looks like a button, and folder names use the same type as everything else.",
    ],
  },
  {
    version: "0.6.83",
    date: "December 19, 2026",
    title: "A clean light look",
    items: [
      "The app starts light, like the website. You can still pick dark in Settings.",
      "Tabs use one plain color, and the moon on the first screen is bigger and easy to see.",
      "The thinking moons no longer bounce or shimmer.",
    ],
  },
  {
    version: "0.6.82",
    date: "December 19, 2026",
    title: "Three tabs",
    items: [
      "The app has three tabs: Chat, Agent and Today. All chats now sits inside Today, one tap from your day.",
      "Today shows ideas to start with and examples for your list. The Agent shows what it can do before you connect a model.",
      "The first chat screen links to Build an app, Compare two AIs and Study kits.",
    ],
  },
  {
    version: "0.6.81",
    date: "December 18, 2026",
    title: "A calmer app with one place for everything",
    items: [
      "Chat now holds your sessions, folders and code projects in one sidebar. The plus button makes a new session, folder or code project.",
      "Hub is now Today. Type once and pick a session, an agent task or several models. Add tasks with times like \"call mom tomorrow 5pm\".",
      "A moon shows while a model thinks, for every model.",
      "Compare opens from the chat box. Ask up to three models, then combine their answers into one.",
      "Ask for a picture in chat and the image shows up in the reply. Studio keeps the gallery.",
      "Settings has a Models and usage page. You see your tokens, what they cost at API prices, and your Claude 5 hour and weekly limits.",
      "Every theme has a light side and a dark side. Switching fades instead of flashing.",
      "Switches show clear on and off states in every theme. Settings ask you to save or cancel before you leave.",
      "New one click connectors: Context7, Hugging Face, Figma, Neon, Netlify and more. Each connector shows its logo and a Reconnect button.",
      "Type /loop 10m and a message to send the message again every 10 minutes.",
      "Friends moved into Community. Automations open from Today.",
      "The desktop menu bar hides. Press Alt to show the menu.",
    ],
  },
  {
    version: "0.6.80",
    date: "December 18, 2026",
    items: ["Hub > Work on my list: the AI takes each open task while you do something else. It writes drafts, works out what you need to know, lists next steps and says what it needs from you. Its work stays with the task."],
  },
  {
    version: "0.6.79",
    date: "December 18, 2026",
    items: [
      "Three tabs: Chat (with Code and Compare inside), Agent for multi-step work, and Hub with your daily brief, tasks and reminders.",
      "A new chat home: the message box in the middle with ideas under it.",
      "Type moonlightc in any terminal on this PC to chat with your models, like claude. moonlightc \"question\" answers once; git diff | moonlightc \"review this\" reads piped text; moonlightc --models lists them.",
    ],
  },
  {
    version: "0.6.78",
    date: "December 16, 2026",
    items: ["If Claude Code gets signed out, the chat shows a Sign in button: approve it in your browser and your message is sent again. No terminal needed."],
  },
  {
    version: "0.6.77",
    date: "December 16, 2026",
    items: [
      "Drag the edge of any panel to resize it: the sidebar, the assistant, the preview, the file list, the console. Sizes are remembered; double-click an edge to reset it.",
      "Full screen for previews, and tablet and phone sizes in Code.",
      "Code for developers: a console for your app, search in all files (Ctrl+P), new, rename and delete files, the code beside the preview, every past change, and Ctrl+B to hide the sidebar.",
      "In the PC app, each Code project has its own Terminal tab, opened in the project's folder. Files you change there show up in the project.",
      "Long messages in Code no longer get cut off at the side.",
    ],
  },
  {
    version: "0.6.76",
    date: "December 16, 2026",
    items: [
      "Claude Code's steps are easier to read: each on its own line, in plain words, with file names instead of long paths.",
      "Hovering MoonlightC on the Windows taskbar while it's minimized no longer shows a zoomed-in corner of the moon.",
    ],
  },
  {
    version: "0.6.75",
    date: "December 13, 2026",
    items: [
      "Code > New project > Start from a folder: bring in a site or game you already have on this computer (like one Claude Code made elsewhere). It previews right away.",
    ],
  },
  {
    version: "0.6.74",
    date: "December 13, 2026",
    items: [
      "Storage is in Cowork now: your PC as your own cloud drive, on every device. It opens straight away; drag files in, download, make folders.",
      "Storage is end-to-end encrypted with post-quantum keys (ML-KEM-768 with X25519, AES-256): fresh keys every session, so nobody in between, us included, can read your files, even with a future quantum computer.",
    ],
  },
  {
    version: "0.6.73",
    date: "December 12, 2026",
    items: [
      "Claude Code in a Code project now works on that project, in its own folder (your home folder > MoonlightC Projects). When it finishes, Preview, Code and Changes show what it made.",
      "PC storage never uses more than 100 GB, and the limit can only be changed on the PC itself.",
      "No other website can show MoonlightC inside its own page (protects against click tricks).",
    ],
  },
  {
    version: "0.6.72",
    date: "December 8, 2026",
    items: [
      "Code projects follow your account: a project you make on your Chromebook (or any device) shows up in Code on your PC, and changes go both ways.",
      "Live preview: when Claude Code starts your site (like localhost:5173), it opens in a panel next to the chat instead of another browser. Pick desktop, tablet or phone size, reload, or type /preview 5173 any time.",
      "A site you start yourself in Code > Terminal offers the same preview.",
    ],
  },
  {
    version: "0.6.71",
    date: "December 8, 2026",
    items: [
      "Live preview: when Claude Code starts your site (like localhost:5173), it opens in a panel next to the chat instead of another browser. Pick desktop, tablet or phone size, reload, or type /preview 5173 any time.",
      "A site you start yourself in Code > Terminal offers the same preview.",
    ],
  },
  {
    version: "0.6.70",
    date: "November 19, 2026",
    items: [
      "PC storage: use your PC's space from your Chromebook or phone, like your own cloud drive. Turn it on at the PC in Settings > PC storage. Files stay in one folder and nothing in it ever runs.",
      "Appearance: 12 more themes, and pointing at one shows it full-size before you pick it.",
    ],
  },
  {
    version: "0.6.69",
    date: "November 18, 2026",
    items: [
      "Commands: type / in a message for plain-word shortcuts like /translate spanish good morning, /summarize or /model claude. Make your own in Settings > Commands.",
      "Appearance has three levels: Simple, More and Full control. Every theme and setup shows a live preview, and Full control adds fonts, text size, plain messages and calm motion.",
      "A memory meter shows how full a long chat is, with Continue in a new chat near the limit. Set a monthly budget in Settings > Usage.",
      "Studio: Improve prompt rewrites your idea into a detailed prompt, and Compare models runs one prompt on up to 3 image models side by side.",
      "Code: when your app hits an error, Fix it hands the error to the assistant to explain and fix.",
      "A free course on the website teaches everything, from your first chat to putting your own site online.",
    ],
  },
  {
    version: "0.6.67",
    date: "November 12, 2026",
    items: [
      "Free uses every free model at every free company by default, or only the ones you pick.",
      "Five more companies with free plans, and models at their limit rest for a while so the next message skips them.",
    ],
  },
  {
    version: "0.6.64",
    date: "November 8, 2026",
    items: [
      "The website has separate pages for models, remote control, Code and the Chrome extension, with scenes that move as you scroll.",
      "A demo video of the real app on the website, with buttons to jump to each part.",
    ],
  },
  {
    version: "0.6.63",
    date: "November 8, 2026",
    items: [
      "A new website: white and silver, with a live preview of the app.",
      "The app now starts in dark mode. You can still pick light or match your device in Settings > Appearance.",
      "The Chrome extension has a new icon and colors, and is ready for the Chrome Web Store.",
    ],
  },
  {
    version: "0.6.62",
    date: "November 7, 2026",
    items: [
      "Keep this PC awake (Settings > General, off by default): while MoonlightC is open, Windows won't put the PC to sleep by itself.",
      "The relay count in the tray panel now counts time when either device uses the relay, and shows minutes under an hour instead of 0.",
    ],
  },
  {
    version: "0.6.61",
    date: "November 6, 2026",
    items: [
      "Type your PIN from another device: Windows ignores remote typing in its own PIN and password boxes, like the one a website's passkey opens. Turn this on in Settings > Remote control, at the PC, and those boxes work from your other devices.",
    ],
  },
  {
    version: "0.6.60",
    date: "November 5, 2026",
    items: [
      "Always on now keeps the window open: the X won't close it, and it stays open after a restart. Turn it off to close MoonlightC normally.",
      "Clicking MoonlightC's own X or title bar from another device could freeze the app. It now frees itself within a few seconds.",
    ],
  },
  {
    version: "0.6.59",
    date: "November 4, 2026",
    items: [
      "Click the MoonlightC tray icon for a small panel: remote control on or off, who's connected, your security level, relay hours, and shortcuts into the app.",
      "Always on (Settings > General, off by default): if something ends MoonlightC, it opens again by itself.",
    ],
  },
  {
    version: "0.6.58",
    date: "October 29, 2026",
    items: [
      "Remote control says clearly when your PC is off or asleep, and when it was last on.",
      "The PC app heals itself: if it ever freezes for 90 seconds it restarts on its own, a crashed page or app server comes back by itself, and no pop-up can freeze it while you're away.",
      "Security levels for your PCs (Settings > Account): Password only, Balanced, Strict or Maximum. Lowering the level needs your two-step code.",
      "The relay for strict networks (school, work) now really works: live video instead of pictures. Settings > Account > Test relay checks it.",
      "Pictures mode no longer jams slow networks.",
      "The New chat button stays readable in dark themes.",
    ],
  },
  {
    version: "0.6.54",
    date: "October 28, 2026",
    items: [
      "Remote control on strict networks (schools, work, hotels): live video waits longer for the relay route and retries through the relay only, instead of falling back to pictures.",
      "Pictures mode is quicker when live video can't connect.",
      "Settings > Account > Test relay checks the relay in one tap and says why if it isn't working.",
      "Send and download files up to 25 MB with remote control.",
      "Hands-free Talk in the desktop app with an OpenAI or Groq key.",
      "Press the up arrow in an empty message box to edit your last message.",
    ],
  },
  {
    version: "0.6.52",
    date: "October 23, 2026",
    items: [
      "Remote control: copy and paste between your device and the PC, drop files on the screen to send them, smooth scrolling, and a live frames-per-second and delay readout.",
      "Remote control full screen sends Alt+F4, Alt+Tab and the Search key to the PC (hold Esc to leave). F1–F12 work too.",
      "Paste a web link in “Type on the computer” and press Open on PC.",
      "Live video reconnects by itself after a Wi-Fi drop.",
      "Locked chats: hide chats behind a PIN (chat menu > Lock chat).",
      "Esc stops a reply. Starter ideas on an empty chat. An optional notification when a reply finishes.",
      "Claude Code follows Settings > Code permission and shows each step it takes.",
      "Long-press the installed app icon for “Remote control my PC”.",
    ],
  },
  {
    version: "0.6.41",
    date: "October 23, 2026",
    items: [
      "Share a chat as a read-only link (chat menu > Share link).",
      "Import your chats from ChatGPT or Claude (Settings > Privacy & data).",
      "Talk mode: a hands-free voice conversation (the sound-wave button next to the mic, in Chrome).",
      "Your own background: a picture, GIF or video, with blur, colors and effects like rain and lanterns (Settings > Appearance).",
      "Remote control works on networks that block direct video, through a relay (others add their own free Cloudflare key in Settings > Account).",
    ],
  },
];
