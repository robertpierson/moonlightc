import fs from "node:fs";
import path from "node:path";
import { Marked } from "marked";
import { BASE } from "./site";

// The blog: one Markdown file per post in content/blog. content/blog/README.md explains how to write one.
// Read when the site is built, never while someone visits.
const DIR = path.join(process.cwd(), "content", "blog");

export interface Post {
  slug: string;
  title: string;
  description: string;
  date: string;
  updated?: string;
  /** Picture for shared links and the top of the post, a path in public/. */
  image?: string;
  /** A YouTube video ID, once the matching video is up. */
  video?: string;
  body: string;
  minutes: number;
}

/** "key: value" lines between two --- lines, then the text. */
export function parsePost(slug: string, file: string): Post {
  const m = file.replaceAll("\r\n", "\n").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`content/blog/${slug}.md must start with --- and its title, description and date.`);
  const head = Object.fromEntries(
    m[1].split("\n").map((l) => {
      const at = l.indexOf(":");
      return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
    }),
  );
  for (const k of ["title", "description", "date"]) if (!head[k]) throw new Error(`content/blog/${slug}.md has no ${k}.`);
  return { slug, title: head.title, description: head.description, date: head.date, updated: head.updated, image: head.image, video: head.video, body: m[2].trim(), minutes: Math.max(1, Math.round(m[2].split(/\s+/).length / 220)) };
}

/** Every post, newest first. */
export function allPosts(): Post[] {
  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".md") && f !== "README.md")
    .map((f) => parsePost(f.slice(0, -3), fs.readFileSync(path.join(DIR, f), "utf8")))
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

export const anchor = (text: string) => text.toLowerCase().replace(/<[^>]+>|&\w+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The post as HTML. The text comes from this repository, so its HTML is trusted. */
export function postHtml(body: string) {
  const md = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        return `<h${depth} id="${anchor(html)}">${html}</h${depth}>`;
      },
      // Pages and pictures of this site are written from its root ("/download").
      link({ href, tokens }) {
        const [page, hash] = href.split("#");
        const to = page.startsWith("/") ? BASE + (BASE && !/\.\w+$|\/$/.test(page) ? `${page}/` : page) + (hash ? `#${hash}` : "") : href;
        return `<a href="${to}">${this.parser.parseInline(tokens)}</a>`;
      },
      image({ href, text }) {
        return `<figure><img class="frame" src="${href.startsWith("/") ? BASE + href : href}" alt="${text}" width="1280" height="800" loading="lazy" decoding="async"><figcaption>${text}</figcaption></figure>`;
      },
      // A picture alone on a line is a figure, which can't sit inside a paragraph.
      paragraph({ tokens }) {
        const html = this.parser.parseInline(tokens);
        return tokens.length === 1 && tokens[0].type === "image" ? html : `<p>${html}</p>`;
      },
      blockquote({ tokens }) {
        return `<div class="note">${this.parser.parse(tokens)}</div>`;
      },
      table(t) {
        const row = (cells: typeof t.header, tag: string) => `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join("")}</tr>`;
        return `<div class="table"><table><thead>${row(t.header, "th")}</thead><tbody>${t.rows.map((r) => row(r, "td")).join("")}</tbody></table></div>`;
      },
    },
  });
  return md.parse(body, { async: false });
}

/** The post's sections, for the list at its top. */
export const sections = (body: string) => [...body.matchAll(/^## (.+)$/gm)].map((m) => ({ id: anchor(m[1]), title: m[1] }));
