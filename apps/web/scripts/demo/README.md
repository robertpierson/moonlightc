# The website's film and pictures

Everything is the real app, filmed headlessly. The AI's answers come from `demo-ai.mjs`, a stand-in server with written
samples, so no AI company is paid. Film again after big UI changes, from `apps/web`:

1. `pnpm dev` with `MOONC_ALLOW_PRIVATE_URLS=1`, so the app may talk to the stand-in server.
2. `node scripts/demo/demo-ai.mjs` (port 4011).
3. `node scripts/demo/lessons.mjs <empty folder> [part,part]` films each part (frames.txt and steps.json) and saves
   screenshots to `<folder>/shots`. Set `BASE` if the app isn't on :3000.
4. `node scripts/demo/encode.mjs <folder>` makes `public/shots/*.webp`, `public/demo/stjarna-demo.mp4` and its poster.
   Copy the chapter times it prints into `DEMO_CHAPTERS` in `src/components/site/pages.ts`.
