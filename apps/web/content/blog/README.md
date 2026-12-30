# Writing for the Stjarna blog

One Markdown file here is one post at `/blog/<file name>`. Add a file, and the blog list, sitemap, RSS feed and search
data pick it up. These rules are for people and for AIs.

    ---
    title: How to run X on your own PC
    description: One or two sentences that answer the search. 70 to 160 characters.
    date: 2026-12-30
    updated: 2027-01-15            (only when the text really changed)
    image: /blog/picture.webp      (optional, 1280x800, in apps/web/public/blog)
    video: YouTubeVideoId          (optional)
    ---

    The first paragraph gives the answer. Then sections that start with `## `.

**Pick one search per post.** The title is what someone would type. The file name is the short form of it. If a post on
the subject exists, improve that one.

**Say only what you checked.** Click names, model names, sizes and prices come from the app or the maker's own page, with
a link. Never invent numbers, reviews, users or test results. Say what doesn't work, too.

**Write plainly.** Short sentences, "you", no hype. No em dashes, no semicolons. Skip "in today's world", "unlock",
"seamless", "game-changer". Don't repeat a keyword to please a search engine.

**Link** to at least one other page here (`/download`, `/features#local`, another post) and to your sources.

**Models with refusals removed:** say they are for adults, that the person is responsible for what they do with them, and
don't give examples of harmful requests.

Run `pnpm --filter @moonc/web test` before you publish. It checks every post against these rules.
