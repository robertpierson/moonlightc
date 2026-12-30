// After the website is built as plain files: adds what search engines and AI assistants read (sitemap.xml, feed.xml,
// llms.txt) and leaves a forwarding page at each old address. Everything comes from the built pages, so it always matches.
// Usage: node scripts/site/finish.mjs [out]
import fs from "node:fs";
import path from "node:path";

const out = path.resolve(process.argv[2] ?? "out");
const SITE = "https://robertpierson.github.io/stjarna";
const esc = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const plain = (s) => s.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

const pages = fs
  .readdirSync(out, { recursive: true })
  .filter((f) => path.basename(f) === "index.html")
  .flatMap((f) => {
    const html = fs.readFileSync(path.join(out, f), "utf8");
    const url = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    if (!url) return [];
    const post = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((d) => d["@type"] === "BlogPosting");
    return [{ url, post, title: plain(html.match(/<title>(.*?)<\/title>/s)?.[1] ?? ""), about: plain(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "") }];
  })
  .sort((a, b) => a.url.localeCompare(b.url));
const posts = pages.filter((p) => p.post).sort((a, b) => b.post.datePublished.localeCompare(a.post.datePublished));
const want = ["/", "/features/", "/download/", "/blog/", "/contact/"].filter((p) => !pages.some((x) => x.url === SITE + p));
if (want.length || !posts.length) throw new Error(`Missing from the built site: ${want.join(", ") || "blog posts"}`);

fs.writeFileSync(
  path.join(out, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${p.url}</loc>${p.post ? `<lastmod>${p.post.dateModified}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`,
);
fs.writeFileSync(
  path.join(out, "feed.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Stjarna blog</title><link>${SITE}/blog/</link><description>Guides to AI on your own computer.</description><language>en</language><atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>\n${posts
    .map((p) => `<item><title>${esc(p.post.headline)}</title><link>${p.url}</link><guid>${p.url}</guid><pubDate>${new Date(`${p.post.datePublished}T12:00:00Z`).toUTCString()}</pubDate><description>${esc(p.post.description)}</description></item>`)
    .join("\n")}\n</channel></rss>\n`,
);
const line = (p) => `- [${p.post?.headline ?? p.title}](${p.url}): ${p.about}`;
fs.writeFileSync(
  path.join(out, "llms.txt"),
  `# Stjarna\n\n> A free, open source app for Windows, Mac and Linux that puts Claude, GPT, Gemini, open models and AI agents in one place, with your own keys.\n\n## Pages\n\n${pages.filter((p) => !p.post).map(line).join("\n")}\n\n## Guides\n\n${posts.map(line).join("\n")}\n\n## Source\n\n- [GitHub](https://github.com/robertpierson/stjarna)\n`,
);

for (const [from, to] of Object.entries(JSON.parse(fs.readFileSync(new URL("moved.json", import.meta.url), "utf8")))) {
  const url = `${SITE}${to}/`;
  fs.mkdirSync(path.join(out, from), { recursive: true });
  fs.writeFileSync(path.join(out, from, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><title>Moved</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${url}"><p>This page is now <a href="${url}">here</a>.</p></html>\n`);
}
console.log(`${pages.length} pages, ${posts.length} posts`);
