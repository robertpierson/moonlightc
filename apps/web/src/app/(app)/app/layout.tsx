import type { Metadata } from "next";

export const metadata: Metadata = { title: "Chat · Stjarna" };

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return children;
}
