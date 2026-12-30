---
title: How to run abliterated Muse Glimmer 1.5 on your own PC
description: Get Muse Glimmer 1.5 30B with its refusals removed, running on your own computer in a few clicks. Which size to pick for 12, 16 or 24 GB, and how to fix slow answers.
date: 2026-12-30
image: /blog/abliterated-models.webp
---

You need two things: a free app that runs models, and the right file for your graphics card. In Stjarna that is one switch and one Download button. The model then runs on your computer, with no key, no cost per message and no internet needed after the download.

> Abliterated models answer things the original refuses. They are for adults, and you are responsible for what you do with the answers.

## What you need

- A Windows, Mac or Linux computer. A graphics card with 12 GB or more is best. Less works, but slower.
- 32 GB of memory if your graphics card has less than 24 GB. The part that doesn't fit on the card goes there.
- About 22 GB of free disk space for the recommended version.

Muse Glimmer 1.5 30B is Meta's open model under the Apache 2.0 license. It reads pictures as well as text. "Abliterated" means someone edited the model's weights so it stops refusing. [Here is how that works](/blog/what-is-an-abliterated-model).

## Install it, step by step

1. [Download Stjarna](/download) and open it. You don't need an account.
2. Open Settings, then Models, then Local models.
3. Click Get the engine. This is the part that runs models. It downloads once.
4. Scroll to Abliterated models, turn on the switch and confirm you are 18 or older.
5. Find Muse Glimmer 1.5 30B abliterated and click Download. The line under the name says how it will run on your PC.
6. When it says the model is ready, click Chat.

![The Abliterated models list in Stjarna, with the size of each model and how it fits this PC](/blog/abliterated-models.webp)

You can pause the download. Start it again later and it carries on where it stopped.

## Pick the right size for your graphics card

The same model comes in several sizes. Smaller files lose some quality. These are the ones from [Abiray's page on Hugging Face](https://huggingface.co/Abiray/Muse-Glimmer-1.5-30B-Uncensored-abliterated-i1-GGUF), with its own hardware advice. Seeing pictures adds one more file of 3.85 GB.

| Your graphics card | Version | Size | Good for |
| --- | --- | --- | --- |
| 24 GB, or a Mac with 32 GB | `Q4_K_M` | 18.0 GB | The default pick |
| 16 GB, text only | `IQ4_XS` | 16.3 GB | Best quality for its size |
| 16 GB with pictures | `IQ3_XS` | 12.6 GB | Chat and everyday work |
| 12 GB | `IQ2_M` | 10.7 GB | Chat and stories, weak at code |

The Download button in the app gets `Q4_K_M`. For another version, paste its name into the box at the top of Local models and press Download:

`hf.co/Abiray/Muse-Glimmer-1.5-30B-Uncensored-abliterated-i1-GGUF:IQ3_XS`

With 12 GB and enough normal memory, you can still run `Q4_K_M`. Stjarna splits it between the card and memory by itself. Answers come slower, but they are better than those of the smallest file.

## Does it refuse less, and is it worse?

The page for this version reports 5 refusals in 100 test questions, against 99 in 100 for the original. It also reports the same score as the original on a general knowledge test. Those are the maker's own numbers, so treat them as a guide.

Expect it to be about as clever as the normal model. It can still be wrong, and it won't warn you as often. Check anything that matters.

## If something goes wrong

**It says Too big for this PC.** Pick a smaller version from the table, or try [abliterated Qwen 3.5 9B](/blog/best-local-ai-for-your-graphics-card), which needs 6.6 GB.

**Answers are slow.** The model is running partly in normal memory. Close games and other heavy apps, or take a smaller version.

**It still refuses.** Start a new chat and ask plainly. A refusal earlier in a chat makes the next one more likely.

## Is this legal?

The original model and this version are both published under Apache 2.0, which allows changing and sharing. What you do with the output is covered by the same laws as anything else you write or do.

Want something bigger? [Run abliterated Qwen4](/blog/abliterated-qwen4) the same way.
