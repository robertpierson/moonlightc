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
export const viewport: Viewport = { themeColor: "#0f1736", viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL("https://moonlightc.vercel.app"),
  appleWebApp: { capable: true, title: "MoonlightC", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  title: "MoonlightC: free AI in your browser",
  description:
    "Chat with AI for free, with no key and no account. Add free keys from Google or Groq, or bring Claude and GPT. Open source.",
  openGraph: {
    type: "website",
    siteName: "MoonlightC",
    url: "/",
    title: "MoonlightC: free AI in your browser",
    description: "No key, no account. Start chatting in seconds, then add any model you like. Open source.",
  },
  twitter: {
    card: "summary_large_image",
    title: "MoonlightC: free AI in your browser",
    description: "No key, no account. Start chatting in seconds, then add any model you like. Open source.",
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
