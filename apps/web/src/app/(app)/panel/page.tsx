import type { Metadata } from "next";
import { ChatApp } from "@/components/chat/chat-app";

export const metadata: Metadata = { title: "MoonlightC", robots: { index: false } };

/** The chat inside the Chrome extension's side panel, beside the page you're on. */
export default function Page() {
  return <ChatApp panel />;
}
