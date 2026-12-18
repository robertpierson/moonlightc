import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MoonlightC",
    short_name: "MoonlightC",
    description: "Every AI in one place, with your own keys.",
    categories: ["productivity", "utilities"],
    // Chrome and Edge on a computer show these in a bigger install window, so people see the app before installing.
    screenshots: [
      { src: "/shots/chat.webp", sizes: "1280x800", type: "image/webp", form_factor: "wide", label: "Chat with any model" },
      { src: "/shots/models.webp", sizes: "1280x800", type: "image/webp", form_factor: "wide", label: "Use your own keys" },
      { src: "/shots/projects.webp", sizes: "1280x800", type: "image/webp", form_factor: "wide", label: "Projects keep files and chats together" },
      { src: "/shots/studio.webp", sizes: "1280x800", type: "image/webp", form_factor: "wide", label: "Make images, video and voice" },
      { src: "/shots/code.webp", sizes: "1280x800", type: "image/webp", form_factor: "wide", label: "Build apps in Code" },
    ],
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
      { name: "New session", short_name: "New session", url: "/app", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Remote control my PC", short_name: "Remote control", url: "/app?open=remote", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
