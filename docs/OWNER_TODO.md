# Things only Shawn can do

Do them in any order. When one is done, tell Claude "done, continue". Older "try this" lists are in the git history of this file.

## Try this: it keeps going (0.8.1 is on your PC, 2 minutes)
1. Ask your local model something long, then open Settings. The counter at the foot of the sidebar keeps rolling.
2. Wait for the note that the answer is ready, and press Open.
3. Open Settings, Models for the big counter.

## Try this: email and calendar in Orbit (5 minutes)
1. Open Stjarna, press Orbit, then Email on the left. Pick Gmail.
2. Press the link to Google's App passwords page. Sign in, type Stjarna as the name, press Create, copy the 16 letters.
   (No such page? Turn on 2-Step Verification in your Google account first.)
3. Paste them in Stjarna next to your address and press Add mailbox. Your inbox shows up.
4. Press "Catch me up". Then open an email and ask Orbit to answer it. Nothing is sent until you press Send.
5. Press Calendar, then add your Google calendar with its secret link. The screen shows where to find it.

## Let Stjarna use Google Drive, Meet, Docs, Sheets, Contacts and Tasks (about 15 minutes, free)
Google only allows this for apps it knows, so it needs a Google app in your name. The Google button stays hidden until this is done.
1. Open https://console.cloud.google.com/projectcreate , name it Stjarna, press Create. Wait until it is selected at the top.
2. Open each address and press Enable:
   https://console.cloud.google.com/apis/library/gmail.googleapis.com
   https://console.cloud.google.com/apis/library/calendar-json.googleapis.com
   https://console.cloud.google.com/apis/library/drive.googleapis.com
   https://console.cloud.google.com/apis/library/sheets.googleapis.com
   https://console.cloud.google.com/apis/library/people.googleapis.com
   https://console.cloud.google.com/apis/library/tasks.googleapis.com
   https://console.cloud.google.com/apis/library/youtube.googleapis.com
3. Open https://console.cloud.google.com/auth/branding and press Get started. App name Stjarna, your email, Audience External. Finish.
4. Open https://console.cloud.google.com/auth/audience and press Publish app. Without this you have to sign in again every week.
5. Open https://console.cloud.google.com/auth/clients , press Create client. Application type: Desktop app. Name: Stjarna. Create.
6. Open https://github.com/robertpierson/stjarna/settings/secrets/actions , press New repository secret, twice:
   name GOOGLE_DESKTOP_CLIENT_ID, paste the Client ID. Then name GOOGLE_DESKTOP_CLIENT_SECRET, paste the Client secret.
7. Tell Claude "Google is set up". The next version of the app has the button.
Good to know: Google shows a warning when people sign in, and allows 100 people in total, until it has checked the app. That check takes weeks and may cost money for the Gmail part. The email feature above doesn't need any of this.

## Put the videos on YouTube (about 5 minutes each, free)

Everything is in the folder `Videos\Stjarna` on your PC. Each video has four files with the same name.

1. Open https://studio.youtube.com and sign in. The first time, it asks you to create a channel. Call it Stjarna.
2. Click **Create** (top right), then **Upload videos**, and drop in the `.mp4`.
3. Open the `.txt` with the same name. Copy the title and the description into their boxes. The chapters work by themselves.
4. Under **Thumbnail**, upload the `.jpg`. YouTube asks for your phone number once before it allows this.
5. Audience: **No, it's not made for kids**. Click **Show more**, paste the tags. Under **Altered content** choose **Yes** if it asks about a realistic voice, because the voice is made by a computer.
6. Click **Next**. Under **Subtitles** choose **Add**, then **Upload file**, **With timing**, and pick the `.srt`.
7. Click **Next** until **Visibility**, choose **Public**, and **Publish**.
8. Send Claude the links. They then go into the matching blog posts.

Best order: `abliterated-qwen4`, `abliterated-muse-glimmer`, `free-ai-key`, `what-is-stjarna`, `code-in-your-folder`. One every few days is better than all at once.

## Get found on Google (10 minutes, free)
1. Open https://search.google.com/search-console and sign in. Choose URL prefix, paste https://robertpierson.github.io/stjarna/ and press Continue.
2. Choose HTML tag. Copy the whole line and send it to Claude. It isn't secret.
3. When Claude says it's live, press Verify. Then open Sitemaps, type sitemap.xml and press Submit.
4. Do you want a public email on the Contact page? Tell Claude which one. Your private one is not on the site.
5. A real address such as stjarna.app looks better in search, but costs money each year. Only if you want it.

## Small things
- Pin Stjarna: open it from Start, right-click its icon on the taskbar, press "Pin to taskbar".
- Chrome extension: open chrome://extensions and press the round arrow on the Stjarna (or MoonlightC) card, once per Chrome profile. After that it updates itself.
- Free AI: keys from Google AI Studio and Groq cost nothing. Settings, Models shows where to get them.
- moonlightc.vercel.app is off until Jan 25, 2027. Your reenvision-test site used up the allowance. Say "fix reenvision-test" before then, or it can happen again.
- Spotify, Slack and Discord sign-in need the website address to work first, so they wait until then too.

## Decided
- No game controller support, no paid tests of any kind. Nothing that spends money.
- No phone or remote control on the website for now.
