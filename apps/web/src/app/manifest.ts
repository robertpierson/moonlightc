import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MoonlightC",
    short_name: "MoonlightC",
    description: "Every AI in one place, with your own keys.",
    id: "/app",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#0f1736",
    theme_color: "#0f1736",
    // Installed on Android, MoonlightC shows in the Share menu of other apps: what's shared lands in the message box.
    share_target: { action: "/app", method: "GET", params: { title: "title", text: "text", url: "url" } },
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press (or right-click) the installed app's icon.
    shortcuts: [
      // Most people want a new chat, so it comes first.
      { name: "New chat", short_name: "New chat", url: "/app", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Remote control my PC", short_name: "Remote control", url: "/app?open=remote", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
