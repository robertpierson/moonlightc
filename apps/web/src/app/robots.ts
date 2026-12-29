import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/app", "/panel"] }, sitemap: "https://moonlightc.netlify.app/sitemap.xml" };
}
