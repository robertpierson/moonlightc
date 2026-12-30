# Plan: 0.7.9, new website, blog, videos, tutorial, email (owner, 2026-12-30 night)

Branches: `claude/site-blog` (website, branding), then `claude/orbit-mail` (app). Commit per item, tick in PROGRESS.md section CC.

1. **Website**: five pages only: Home, Features, Download, Blog, Contact (privacy and terms in the footer). No moon, no
   Learn, no Course, no phone or remote control. Old addresses forward to the new ones. iPhone background bug: the grain
   was an SVG noise filter that Safari paints only in part, so it goes away.
2. **Blog**: one Markdown file per post in `apps/web/content/blog`. `README.md` there tells an AI how to write one, a test
   checks every post. Sitemap, RSS, canonical links and structured data are made from the built pages.
3. **Branding**: extension pictures, file names people see, folders, maintainer, README, share picture.
4. **Tutorial in the app**: optional, for anyone new, with or without an account.
5. **Email in Orbit**, next to the calendar, and Google connectors for business: Gmail, Calendar, Meet, Drive, Docs, Sheets,
   Contacts, Tasks. Sending always waits for a click.
6. **Videos** for YouTube, filmed in the real app with a voice and captions. Uploading is the owner's step.
7. Tests, 0.7.9 as a private draft, install on the owner's PC. Publishing needs the owner's word.
