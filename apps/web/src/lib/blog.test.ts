import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allPosts, anchor, parsePost, postHtml, sections } from "./blog";

const PAGES = ["/features", "/download", "/blog", "/contact"];
const posts = allPosts();

// The rules in content/blog/README.md, checked for every post.
describe.each(posts.map((p) => [p.slug, p] as const))("blog post %s", (slug, p) => {
  it("has a searchable title, description and date", () => {
    expect(slug).toMatch(/^[a-z0-9-]{5,60}$/);
    expect(p.title.length).toBeLessThanOrEqual(65);
    expect(p.description.length).toBeGreaterThanOrEqual(70);
    expect(p.description.length).toBeLessThanOrEqual(175);
    for (const d of [p.date, p.updated ?? p.date]) expect(new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10)).toBe(d);
  });
  it("reads plainly", () => {
    expect(p.title + p.description + p.body).not.toMatch(/\u2014|;|MoonlightC|seamless|unlock the|game-changer|in today.s world/i);
    expect(sections(p.body).length).toBeGreaterThan(2);
  });
  it("links only to pages and pictures that exist", () => {
    const own = [...p.body.matchAll(/\]\((\/[^)#\s]*)/g)].map((m) => m[1]);
    expect(own.length).toBeGreaterThan(0);
    for (const to of [...own, ...(p.image ? [p.image] : [])]) {
      const ok = PAGES.includes(to) || posts.some((x) => `/blog/${x.slug}` === to) || fs.existsSync(path.join(process.cwd(), "public", to));
      expect(ok, to).toBe(true);
    }
  });
});

it("turns Markdown into safe page parts", () => {
  expect(anchor("What's the catch?")).toBe("what-s-the-catch");
  const html = postHtml("## A & B\n\n[x](/download)\n\n![Pic](/a.webp)\n\n> note\n\n| a | b |\n| --- | --- |\n| 1 | 2 |");
  expect(html).toContain('<h2 id="a-b">');
  expect(html).toContain('href="/download"');
  expect(html).not.toContain("<p><figure");
  expect(html).toContain('<div class="note"><p>note</p>');
  expect(html).toContain("<td>2</td>");
  expect(() => parsePost("x", "no header")).toThrow(/must start with/);
  expect(() => parsePost("x", "---\ntitle: a\n---\nb")).toThrow(/no description/);
});
