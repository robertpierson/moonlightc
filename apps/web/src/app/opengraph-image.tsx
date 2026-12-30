import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The picture shown when someone shares a Stjarna link (Discord, iMessage, X...): the headline over a pale sky,
// with the moon's edge rising along the bottom, like the website.
export const alt = "Stjarna: free AI in your browser. No key, no account.";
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
          background: "linear-gradient(180deg, #cfe6f3 0%, #eaf3f7 45%, #fdf6e6 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 64, fontSize: 30, fontWeight: 600, color: "#1b2a3a" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a page */}
          <img src={logo} alt="" width={48} height={48} />
          Stjarna
        </div>
        <div style={{ marginTop: 44, fontSize: 104, fontWeight: 600, letterSpacing: -5, lineHeight: 1, color: "#1b2a3a", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <span>Free AI,</span>
          <span>in your browser.</span>
        </div>
        <div style={{ marginTop: 28, fontSize: 30, color: "#4a5c6c" }}>No key. No account. Open source.</div>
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
