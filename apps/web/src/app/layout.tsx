import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./themes.css";
import { Glass } from "@/components/glass";
import { ClearWindow } from "@/components/clear-window";
import { RegisterSW } from "@/components/register-sw";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// "cover" lets the app reach the screen's edges on phones with a notch; globals.css keeps buttons clear of them.
export const viewport: Viewport = { themeColor: "#152230", viewportFit: "cover" };

const SITE_ONLY = process.env.NEXT_PUBLIC_STATIC_SITE === "1";
const SHARE = { url: "https://robertpierson.github.io/stjarna/share.png", width: 1200, height: 630 };
const TITLE = SITE_ONLY ? "Stjarna: every AI in one app" : "Stjarna: free AI in your browser";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ONLY ? "https://robertpierson.github.io" : "https://moonlightc.vercel.app"),
  appleWebApp: { capable: true, title: "Stjarna", statusBarStyle: "black-translucent" },
  icons: { apple: `${SITE_ONLY ? "/stjarna" : ""}/icons/apple-touch-icon.png` },
  title: TITLE,
  description:
    SITE_ONLY
      ? "Chat, code and hand off jobs with Claude, GPT, Gemini and more, with your own keys. Free and open source for Windows, Mac and Linux."
      : "Chat with AI for free, with no key and no account. Add free keys from Google or Groq, or bring Claude and GPT. Open source.",
  openGraph: {
    type: "website",
    siteName: "Stjarna",
    url: SITE_ONLY ? "/stjarna/" : "/",
    images: [SHARE],
    title: TITLE,
    description: SITE_ONLY ? "Claude, GPT, Gemini and more in one place, with your own keys. Free and open source." : "No key, no account. Start chatting in seconds, then add any model you like. Open source.",
  },
  twitter: {
    card: "summary_large_image",
    images: [SHARE],
    title: TITLE,
    description: SITE_ONLY ? "Claude, GPT, Gemini and more in one place, with your own keys. Free and open source." : "No key, no account. Start chatting in seconds, then add any model you like. Open source.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ClearWindow />
        <Glass />
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
