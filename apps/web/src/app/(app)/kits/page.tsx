import type { Metadata } from "next";
import { KitsGallery } from "./kits-gallery";

export const metadata: Metadata = {
  title: "Study kits · MoonlightC",
  description: "Ready-made AI study helpers: quiz yourself, make flashcards, get essay feedback and more. Free, no account.",
  openGraph: { title: "Study kits", description: "Ready-made AI study helpers. Free, no account.", siteName: "MoonlightC" },
};

export default function Page() {
  return <KitsGallery />;
}
