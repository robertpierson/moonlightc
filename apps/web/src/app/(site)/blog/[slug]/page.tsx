import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cta, SITE_VIEWPORT, SitePage } from "@/components/site/chrome";
import { JsonLd } from "@/components/site/json-ld";
import { dateText, PostList } from "@/components/site/post-list";
import { allPosts, postHtml, sections } from "@/lib/blog";
import { pageMeta, pageUrl, SITE_URL } from "@/lib/site";

export const viewport = SITE_VIEWPORT;
export const generateStaticParams = () => allPosts().map(({ slug }) => ({ slug }));

const find = async (params: PageProps<"/blog/[slug]">["params"]) => {
  const { slug } = await params;
  return allPosts().find((p) => p.slug === slug) ?? notFound();
};

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const p = await find(params);
  return pageMeta(`/blog/${p.slug}`, p.title, p.description, { type: "article", published: p.date, updated: p.updated ?? p.date, image: p.image });
}

export default function BlogPost({ params }: PageProps<"/blog/[slug]">) {
  return (
    <Suspense>
      <Article params={params} />
    </Suspense>
  );
}

async function Article({ params }: Pick<PageProps<"/blog/[slug]">, "params">) {
  const p = await find(params);
  const url = pageUrl(`/blog/${p.slug}`);
  const parts = sections(p.body);
  const publisher = { "@type": "Organization", name: "Stjarna", url: `${SITE_URL}/`, logo: `${SITE_URL}/icons/icon-512.png` };
  return (
    <SitePage>
      <JsonLd
        data={{
          "@type": "BlogPosting",
          headline: p.title,
          description: p.description,
          datePublished: p.date,
          dateModified: p.updated ?? p.date,
          mainEntityOfPage: url,
          image: SITE_URL + (p.image ?? "/icons/icon-512.png"),
          author: publisher,
          publisher,
        }}
      />
      <JsonLd
        data={{
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Blog", item: pageUrl("/blog") },
            { "@type": "ListItem", position: 2, name: p.title, item: url },
          ],
        }}
      />
      <article>
        <header className="band pt-10 pb-14 sm:pt-14 sm:pb-16">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <Link href="/blog" className="link">
              All posts
            </Link>
            <h1 className="mt-5 text-[clamp(2.25rem,5.5vw,3.75rem)] leading-[1.04]">{p.title}</h1>
            <p className="mt-5 text-lg text-[var(--mist)] sm:text-xl">{p.description}</p>
            <p className="mt-5 text-[var(--faint)]">
              <time dateTime={p.updated ?? p.date}>{p.updated ? `Updated ${dateText(p.updated)}` : dateText(p.date)}</time>, {p.minutes} minute read
            </p>
          </div>
        </header>
        <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
          {p.video && (
            <iframe
              title={`Video: ${p.title}`}
              src={`https://www.youtube-nocookie.com/embed/${p.video}`}
              allow="encrypted-media; picture-in-picture; fullscreen"
              loading="lazy"
              className="frame mb-10 aspect-video w-full"
            />
          )}
          {parts.length > 3 && (
            <nav aria-label="In this post" className="mb-4 border-l-2 border-[var(--sun)] pl-5">
              <ul className="grid gap-1.5">
                {parts.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="link">
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <div className="prose-site" dangerouslySetInnerHTML={{ __html: postHtml(p.body) }} />
        </div>
      </article>
      <section aria-labelledby="next" className="mx-auto max-w-6xl px-4 pt-24 sm:px-6">
        <h2 id="next" className="text-3xl">
          Read next
        </h2>
        <PostList posts={allPosts().filter((x) => x.slug !== p.slug).slice(0, 3)} />
      </section>
      <Cta title="Try it in Stjarna." body="Every AI in one app. Free and open source, for Windows, Mac and Linux.">
        <Link href="/download" className="btn-primary px-7 py-3.5 text-lg">
          Download free
        </Link>
      </Cta>
    </SitePage>
  );
}
