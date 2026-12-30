import Link from "next/link";
import { SITE_VIEWPORT } from "@/components/site/chrome";
import { DocPage } from "@/components/site/doc-page";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/privacy", "Privacy · Stjarna", "What Stjarna keeps on your computer, what goes to the AI company you pick, and what an optional account stores.");
export const viewport = SITE_VIEWPORT;

export default function Privacy() {
  return (
    <DocPage title="Privacy" updated="December 30, 2026">
      <p>Stjarna is free, open-source software. We don&apos;t sell AI and we don&apos;t sell data. This page explains exactly what happens to your information.</p>
      <h2>What stays on your device</h2>
      <ul>
        <li>Your API keys, chats, modes and settings are stored on your device: in the app on your computer, or in your browser if you use the web version. If you sign in, they also sync to your account (see below).</li>
        <li>Chats in Private mode are never stored anywhere.</li>
        <li>Python you or the AI runs executes on your device, closed off from the rest of it.</li>
        <li>A model that runs on your own PC answers there. Those messages go nowhere.</li>
      </ul>
      <h2>Where your messages go</h2>
      <ul>
        <li>In the PC app, your computer sends each message and the key it needs straight to the provider you chose (for example Anthropic, OpenAI or Google).</li>
        <li>In the web version, when you send a message, check a key, use web tools or voice typing, your browser sends the request and the key it needs to our server, which forwards it to the provider you chose (for example Anthropic, OpenAI or Google) and streams the answer back.</li>
        <li>Passing a request on, we don&apos;t store or log your keys, your messages, your audio or the answers. Our hosting provider (Vercel) keeps standard request logs (time, path, status) for operating the service.</li>
      </ul>
      <h2>The Chrome extension</h2>
      <ul>
        <li>The extension does nothing on a tab until you turn on &quot;Use the tab I&apos;m on&quot; in its side panel. The tab you&apos;re on at that moment is shared, and so is the tab in front of you each time you send a message in the panel. A shared tab stays shared, with a banner on it, until you stop or 15 minutes pass without use. The extension reads that tab&apos;s text and clicks or types there when the AI in Stjarna asks, and passes what it read to Stjarna in the same browser, which sends it to the AI company you chose. If you chose a model on your own PC, it goes to the Stjarna app there instead, through our account service. The AI can also open tabs of its own, which are shared the same way. Turning it off stops sharing every tab.</li>
        <li>Which tabs are shared is kept until you close the browser. A log of what the AI did stays in the extension on your device. Neither is sent to us.</li>
      </ul>
      <h2>The providers you choose</h2>
      <p>Each AI or search provider you connect handles your requests under its own privacy policy. Read theirs before you connect them. Voice typing without an OpenAI or Groq key uses your browser&apos;s built-in speech service, which may send audio to the browser maker.</p>
      <h2>Accounts and usage stats</h2>
        <p>An account is optional. If you create one, we store your email or sign-in provider (Google, GitHub, Apple, Discord or Microsoft), your name, username and picture choice, your onboarding answers (what you use AI for, which tools you use, how you heard about us, an optional phone number, your starting layout), how you signed up and the campaign or site that sent you, and your country.</p>
        <p>Signed-in usage stats record which features you use, which AI providers you connected (names only), whether a message went to a cloud or local model, your country, device type, operating system and browser, and when you used the app. They never include your messages, prompts, files or keys. In the EU, EEA, UK and Switzerland we only count anything after you say yes. Download buttons and website visits are counted anonymously: for a visit, only the page and the name of the site or link tag that sent you, with no cookies. The same goes for your first message (only the name of the site or link tag that first sent you, never what you wrote) and for opening a shared link (each link keeps a count that only the person who made it can see).</p>
        <p>
          When you&apos;re signed in, your chats (titles and messages), settings, projects and memory sync through our database (Supabase) so they show up on your other devices, and your API keys sync too, stored encrypted (Supabase Vault). Chats in Private mode, and big files or pictures you attach, stay on the device they came from.
        </p>
        <p>
          If you share a chat, a copy of its text is stored and anyone with the link can read it, until you stop sharing it (Settings &gt; Privacy &amp; data). If you use remote control, we store your computers&apos; names, app versions and when they were last online; the screen, files and commands go straight between your devices, or through a relay (Cloudflare) on networks that block direct connections, which doesn&apos;t keep them. If you add your own relay key, it&apos;s stored encrypted.
        </p>
        <p>
          Friends: people find you only by your exact username. Messages with a friend are stored in our database so they reach both of you, and only the two of you can read them; unsending deletes one. Ask AI in a friend chat sends the last few messages to your own AI provider. In Community, what you share is public, with the name you choose. PC storage files go straight between your own devices and are never stored by us.
        </p>
        <p>In Settings &gt; Account you can download all your account data or delete your account, which removes everything tied to it.</p>
      <h2>Children</h2>
      <p>Stjarna is not for children under 13.</p>
      <h2>Contact</h2>
      <p>
        Ask on the <Link href="/contact">contact page</Link>. Messages there are public, so leave out private details.
      </p>
    </DocPage>
  );
}
