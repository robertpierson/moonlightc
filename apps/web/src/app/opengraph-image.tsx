import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The picture shown when someone shares a Stjarna link (Discord, iMessage, X...): the headline over a pale sky,
// with the moon's edge rising along the bottom, like the website.
const SITE_ONLY = process.env.NEXT_PUBLIC_STATIC_SITE === "1";
export const alt = SITE_ONLY ? "Stjarna: every AI in one app." : "Stjarna: free AI in your browser. No key, no account.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const logo = `data:image/png;base64,${await readFile(join(process.cwd(), "public/icons/icon-192.png"), "base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          position: "relative",
          overflow: "hidden",
          background: "linear-gradient(180deg, #cfe0f7 0%, #e6e2f6 46%, #ffe9d6 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 64, fontSize: 30, fontWeight: 600, color: "#2f3a58" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a page */}
          <img src={logo} alt="" width={48} height={48} />
          Stjarna
        </div>
        <div style={{ marginTop: 44, fontSize: 104, fontWeight: 600, letterSpacing: -5, lineHeight: 1, color: "#2f3a58", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <span>{SITE_ONLY ? "Every AI," : "Free AI,"}</span>
          <span>{SITE_ONLY ? "in one app." : "in your browser."}</span>
        </div>
        <div style={{ marginTop: 28, fontSize: 30, color: "#56607d" }}>{SITE_ONLY ? "Your keys. No account. Open source." : "No key. No account. Open source."}</div>
        {/* The moon's edge, with a soft halo. */}
        <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
          <defs>
            <radialGradient id="m" cx="600" cy="560" r="1000" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#fffaf0" />
              <stop offset="0.25" stopColor="#fdebc8" />
              <stop offset="0.6" stopColor="#f6cd97" />
              <stop offset="1" stopColor="#e8ae7c" />
            </radialGradient>
          </defs>
          <circle cx="600" cy="1590" r="1060" fill="#ffffff" opacity="0.55" />
          <circle cx="600" cy="1590" r="1040" fill="#ffffff" opacity="0.7" />
          <circle cx="600" cy="1590" r="1020" fill="url(#m)" />
        </svg>
      </div>
    ),
    size,
  );
}
