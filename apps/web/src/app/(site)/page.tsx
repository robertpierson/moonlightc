import { SITE_VIEWPORT } from "@/components/site/chrome";
import { Landing } from "@/components/site/landing";
import { pageMeta } from "@/lib/site";

export const viewport = SITE_VIEWPORT;
export const metadata = pageMeta("/", "Stjarna: every AI in one app, free and open source", "Chat, code and schedule jobs with Claude, GPT, Gemini and open models on your own PC. Your keys, no markup. Free for Windows, Mac and Linux.");

export default function Home() {
  return <Landing />;
}
