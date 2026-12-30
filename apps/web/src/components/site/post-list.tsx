import Link from "next/link";
import type { Post } from "@/lib/blog";

export const dateText = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

/** Posts as a plain list: the title and what you'll be able to do after reading it. */
export function PostList({ posts }: { posts: Post[] }) {
  return (
    <ul className="mt-10 border-t border-[var(--line)]">
      {posts.map((p) => (
        <li key={p.slug} className="border-b border-[var(--line)]">
          <Link href={`/blog/${p.slug}`} className="group grid gap-x-10 gap-y-2 py-7 md:grid-cols-[1.1fr_1fr]">
            <h3 className="text-[1.45rem] leading-tight group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4 md:text-2xl">{p.title}</h3>
            <div>
              <p className="text-lg text-[var(--mist)]">{p.description}</p>
              <p className="mt-2 text-sm text-[var(--faint)]">
                <time dateTime={p.date}>{dateText(p.date)}</time>, {p.minutes} minute read
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
