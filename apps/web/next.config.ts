import { randomBytes } from "node:crypto";
import path from "node:path";
import type { NextConfig } from "next";
import moved from "./scripts/site/moved.json";

// The desktop app runs this same app as a local server, so its build is self-contained ("standalone").
const desktop = process.env.DESKTOP_BUILD === "1";
// The website alone, as plain files for GitHub Pages (.github/workflows/site.yml, which first takes the app's own pages out).
const site = process.env.NEXT_PUBLIC_STATIC_SITE === "1";

// The Chrome extension's ID, which comes from "key" in apps/extension/manifest.json. A copy from the Chrome Web Store
// would get its own ID: add it here then.
const EXTENSION = "chrome-extension://oclelbdlmkekkbmhebfaomffnlennabi";

// The Code preview loads its runtime with CORS so the app's real error messages reach "Fix it" (not "Script error.").
const headers: NextConfig["headers"] = async () => [
  { source: "/preview-runtime.js", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
  {
    // No other site can frame Stjarna (clickjacking), guess file types, or read full page addresses.
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ],
  },
  // The one page our own Chrome extension may frame, for its side panel. (Browsers follow this over X-Frame-Options.)
  { source: "/panel", headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' ${EXTENSION}` }] },
];

const nextConfig: NextConfig = {
  ...(desktop ? { output: "standalone", distDir: ".next-desktop", outputFileTracingRoot: path.join(__dirname, "../..") } : {}),
  ...(site ? { output: "export", basePath: "/stjarna", trailingSlash: true, images: { unoptimized: true } } : {}),
  // Which release this is (the commit on Vercel, the deploy on Netlify, empty elsewhere), so an open tab can tell a newer one went live.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.DEPLOY_ID ?? "", ON_NETLIFY: process.env.NETLIFY ? "1" : "" },
  // The PC app signs in to Google by itself, so its Google app ID goes into its build. Google counts the "secret" of a
  // desktop app as public: it can't be kept secret on someone's own computer, and each sign-in is protected by PKCE.
  ...(desktop && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { compiler: { defineServer: { "process.env.GOOGLE_CLIENT_ID": process.env.GOOGLE_CLIENT_ID, "process.env.GOOGLE_CLIENT_SECRET": process.env.GOOGLE_CLIENT_SECRET } } }
    : {}),
  // Signs the 5-minute location notes (lib/attest.ts). Only this site reads them back, so on Netlify each deploy makes
  // its own secret. Server code only, never in what browsers get.
  ...(process.env.NETLIFY ? { compiler: { defineServer: { "process.env.ATTEST_SECRET": randomBytes(32).toString("hex") } } } : {}),
  // Plain files are made once, whole: no pages in parts. "use cache" stays for the release list.
  ...(site ? { experimental: { useCache: true } } : { cacheComponents: true, partialPrefetching: true }),
  // Old pages lead to the ones that replaced them. (On the plain-files site, scripts/site/finish.mjs does this.)
  ...(site ? {} : { redirects: async () => Object.entries(moved).map(([source, destination]) => ({ source, destination, permanent: false })), headers }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
