---
title: How to run abliterated Qwen4 35B on your own PC
description: Download and run abliterated Qwen4 35B-A3B on your own computer, even with a 12 GB graphics card. The two-part files, which version to take, and real speed.
date: 2026-12-30
image: /blog/abliterated-models.webp
---

Abliterated Qwen4 35B-A3B runs on a normal gaming PC. We ran it on a 12 GB graphics card with 32 GB of memory: it loaded in 11 seconds and wrote about 10 tokens a second, roughly as fast as you read. In Stjarna you get it with one switch and one Download button.

> Abliterated models answer things the original refuses. They are for adults, and you are responsible for what you do with the answers.

## What you need

- 32 GB of memory and a graphics card with 12 GB. With more of either, it gets faster.
- About 32 GB of free disk space.
- A computer with Windows, Mac or Linux.

Qwen4 35B-A3B is a mixture of experts. It has 35 billion parameters but uses only a small part of them for each word. That is why it works when most of it sits in normal memory instead of on the card.

## Install it, step by step

1. [Download Stjarna](/download) and open it. No account needed.
2. Open Settings, then Models, then Local models.
3. Click Get the engine, once.
4. Scroll to Abliterated models, turn on the switch and confirm you are 18 or older.
5. Next to Qwen4 35B-A3B abliterated, click Download. It is about 32 GB, so give it time. You can pause it.
6. When it says the model is ready, click Chat.

![The Abliterated models list in Stjarna, with the size of each model and how it fits this PC](/blog/abliterated-models.webp)

## Why the file comes in two parts

Many people download Qwen4, start it, and get an error. The usual reason is a missing file. This model comes in two parts: the model itself and a large table that belongs to it. Both must be there. A third small file lets it see pictures.

Stjarna gets all of them and keeps them together. If you download by hand from [the Hugging Face page](https://huggingface.co/SC117/Qwen4-35B-A3B-abliterated-UD-GGUF), take every file from the folder of the version you want.

## Which version to take

| Version | All files together | Take it if |
| --- | --- | --- |
| `UD-IQ2_XS` | 25.4 GB | You are short on memory |
| `UD-Q3_K_XL` | 31.8 GB | You have 12 GB on the card and 32 GB of memory |
| `UD-Q4_K_M` | 36.1 GB | You have 16 GB or more on the card and 32 GB of memory, or 64 GB |

The Download button gets `UD-Q3_K_XL`. For another one, paste its name into the box at the top of Local models:

`hf.co/SC117/Qwen4-35B-A3B-abliterated-UD-GGUF:UD-IQ2_XS`

## Make it faster

- Close games and browser windows full of tabs. It needs the memory.
- Keep chats short. When the ring next to Send fills up, use Compact.
- Set the effort bar to Low for simple questions, so it thinks less before it answers.

## If something goes wrong

**It says Too big for this PC.** Take `UD-IQ2_XS`, or a smaller model from [this list by graphics card](/blog/best-local-ai-for-your-graphics-card).

**The first answer takes long.** The model is being loaded from disk. The next ones start sooner.

**The PC gets slow while it answers.** That is normal when memory is nearly full. Close other apps or take a smaller version.

## Qwen4 or Muse Glimmer 1.5?

Qwen4 needs more memory in total but runs well when little of it is on the card. Muse Glimmer 1.5 is better if you have a 24 GB card, because all of it fits there. [Here is the Muse Glimmer guide](/blog/abliterated-muse-glimmer-1-5).
