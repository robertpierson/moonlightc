import type { Metadata } from "next";
import { KitsGallery } from "./kits-gallery";

export const metadata: Metadata = {
  title: "Study kits · MoonlightC",
  description: "Ready-made AI learning tools that help you understand the material: practice questions, flashcards, writing feedback and more. Free, no account.",
  openGraph: { title: "Study kits", description: "AI learning tools that help you understand the material. Free, no account.", siteName: "MoonlightC" },
};

export default function Page() {
  return <KitsGallery />;
}
