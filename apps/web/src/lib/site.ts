/** The website as plain files on GitHub Pages (.github/workflows/site.yml). The web app itself isn't there. */
export const STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_SITE === "1";
/** Put before the address of a file in public/ (Next adds it to links and imported pictures by itself). */
export const BASE = STATIC_SITE ? "/stjarna" : "";

/** Where the public website lives. Search engines are told this is the one address, whichever copy they read. */
export const SITE_URL = "https://robertpierson.github.io/stjarna";
/** A page's full public address: "/features" becomes https://…/stjarna/features/. */
export const pageUrl = (path: string) => SITE_URL + (path === "/" ? "/" : `${path.replace(/\/$/, "")}/`);

/** Title, description, share card and the page's one true address. */
export function pageMeta(path: string, title: string, description: string, extra: { type?: "article"; published?: string; updated?: string; image?: string } = {}) {
  const images = [extra.image ? { url: SITE_URL + extra.image, width: 1280, height: 800 } : { url: `${SITE_URL}/share.png`, width: 1200, height: 630 }];
  const url = pageUrl(path);
  return {
    title,
    description,
    alternates: { canonical: url, types: { "application/rss+xml": `${SITE_URL}/feed.xml` } },
    openGraph: {
      siteName: "Stjarna",
      url,
      title,
      description,
      images,
      ...(extra.type ? { type: extra.type, publishedTime: extra.published, modifiedTime: extra.updated } : { type: "website" as const }),
    },
    twitter: { card: "summary_large_image" as const, title, description, images: images.map((i) => i.url) },
  };
}
