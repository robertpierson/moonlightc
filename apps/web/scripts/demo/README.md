# The website's film and pictures

Everything is the real app, filmed headlessly. The AI's answers come from `demo-ai.mjs`, a stand-in server with written
samples, so no AI company is paid. Film again after big UI changes, from `apps/web`:

1. `pnpm dev` with `MOONC_ALLOW_PRIVATE_URLS=1`, so the app may talk to the stand-in server.
2. `node scripts/demo/demo-ai.mjs` (port 4011).
3. `node scripts/demo/lessons.mjs <empty folder> [part,part]` films each part (frames.txt and steps.json) and saves
   screenshots to `<folder>/shots`. Set `BASE` if the app isn't on :3000.
4. `node scripts/demo/encode.mjs <folder>` makes `public/shots/*.webp`, `public/demo/stjarna-demo.mp4` and its poster.
   Copy the chapter times it prints into `DEMO_CHAPTERS` in `src/components/site/pages.ts`.

## The YouTube videos

`videos.mjs` has each video's words and what happens on screen meanwhile. `youtube.mjs` speaks the words, films the real
app and joins them. For each video it writes the film (1080p), captions, a thumbnail, and a text file with the title,
description, chapters and tags. The films don't go into this repository. From `apps/web`:

1. Once: put `kokoro-v1.0.onnx` and `voices-v1.0.bin` from
   [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) in a folder. The voice runs on
   this computer. `uv` and `ffmpeg` have to be installed.
2. `pnpm dev` with `MOONC_ALLOW_PRIVATE_URLS=1` and `MOONC_TEST_MAIL_PORTS=4051,4052`, `node scripts/demo/demo-ai.mjs`, and
   `node e2e/mock-mail.mjs` for the email one.
3. `node scripts/demo/youtube.mjs <output folder> <voice folder> [video,video]`

It prints `FAILED` for a scene that couldn't find something on screen, with a picture of what was there. Don't save code
while it films, because the dev server reloads the page.
