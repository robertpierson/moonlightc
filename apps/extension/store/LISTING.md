# Chrome Web Store listing (copy and paste these)

Upload: the zip from `pnpm --filter @moonc/extension zip` (apps/web/public/downloads/stjarna-chrome-extension.zip).

**Name:** Stjarna

**Summary (132 characters max):**
Chat with Stjarna beside any page. It can read and use the tab you are on, only when you turn that on.

**Category:** Productivity. **Language:** English.

**Description:**
Stjarna puts every AI in one app, with your own keys. This extension lets the AI in Stjarna work in your browser:

- Click the icon and a chat opens beside the page, with the models and chats you already have in Stjarna.
- Turn on "Use the tab I'm on" and the AI can read that tab, click, type and open links there.
- It is off until you turn it on. Then it sees that tab, and the tab in front of you each time you send a message. Other tabs stay private.
- Buying, sending, posting, deleting and submitting forms always wait for you to click Allow, in a window the web page can't draw over.
- A banner on every shared tab shows it's shared, with a Stop button. Alt+Shift+M stops sharing everything.
- Sharing ends by itself after 15 minutes without use.
- Activity in the panel lists everything the AI did.

Works with the Stjarna app for Windows, Mac and Linux: robertpierson.github.io/stjarna. Free and open source: github.com/robertpierson/stjarna

**Images:** store/1-shared-tab.png, store/2-panel.png, store/3-confirm.png (1280x800); small promo tile store/promo-440x280.png; icon icons/128.png.

**Privacy policy URL:** https://robertpierson.github.io/stjarna/privacy/

## Before uploading

Remove "key" from the manifest in the zip (the store refuses it) and, once the store gives the extension its own ID, add that ID to EXTENSION in apps/web/next.config.ts. Without it the side panel stays blank.

## Privacy practices tab

**Single purpose:** A Stjarna chat in the side panel that can read and act in the browser tab the user lets it use.

**Permission justifications:**
- tabs: find the tab the user shared and show its title and address to Stjarna.
- tabGroups: put the tabs the AI uses in a blue "Stjarna" group, so the user can see which ones they are.
- sidePanel: show the Stjarna chat beside the page.
- scripting: read the shared tab's text and perform the click or typing the user's AI asked for, only in tabs the user shared.
- storage: remember which tabs are shared (until the browser closes) and keep the activity log on this device.
- Host permission (all sites): the user can share a tab on any website, so the extension must be able to run on whichever site they pick. It does nothing on a tab until the user shares it.

**Remote code:** No. All code is in the package.

**Data usage:** Website content (only from tabs the user shares) is sent to the Stjarna web app open in the same browser, which passes it to the AI company the user chose, to answer the user's request. Not sold, not used for anything else, not used for creditworthiness or lending. Tick: "Website content". Certify the three disclosures.
