import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./themes.css";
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
  title: "MoonlightC",
  description: "Every AI in one place: cloud models, local models, creative tools and your own computers.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
