import { PageHero, SITE_VIEWPORT, SitePage } from "@/components/site/chrome";
import { PostList } from "@/components/site/post-list";
import { allPosts } from "@/lib/blog";
import { pageMeta } from "@/lib/site";

export const viewport = SITE_VIEWPORT;
export const metadata = pageMeta("/blog", "Blog: guides to AI on your own computer · Stjarna", "Step-by-step guides: run open and abliterated models on your PC, use AI for free, and get real work done with Claude, GPT and Gemini.");

export default function Blog() {
  return (
    <SitePage>
      <PageHero title="Blog" body="How to run AI on your own computer, use it for free, and get real work out of it." />
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <h2 className="sr-only">All posts</h2>
        <PostList posts={allPosts()} />
      </div>
    </SitePage>
  );
}
