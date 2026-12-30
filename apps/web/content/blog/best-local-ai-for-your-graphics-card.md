---
title: Which AI model can your graphics card run?
description: Pick a local AI model by the memory on your graphics card, from 8 GB to 24 GB. What the sizes mean, what runs with no card at all, and how to check yours.
date: 2026-12-30
image: /blog/local-models.webp
---

The memory on your graphics card decides which AI models run fast on your PC. With 8 GB, take a 9B model. With 12 GB, up to 14B. With 24 GB, a 30B model fits completely. Bigger ones still run if you have enough normal memory, only slower.

## Pick by graphics card

| Card memory | Try this | Download |
| --- | --- | --- |
| 8 GB | Qwen 3.5 9B | 6.6 GB |
| 12 GB | Gemma 4 12B or Qwen 3 14B | 7.6 to 9 GB |
| 12 GB and 32 GB of memory | Qwen4 35B-A3B | 32 GB |
| 24 GB | Muse Glimmer 1.5 30B | 17.4 GB |

Leave 1 to 2 GB of the card free. The chat itself needs room, and so does your screen.

## Check how much you have

On Windows, press Ctrl+Shift+Esc, open Performance and click GPU. Look for Dedicated GPU memory. A Mac with an M chip shares its memory between everything, so a Mac with 32 GB can use most of it for a model.

Or skip this. Stjarna reads your hardware and writes under each model whether it runs fully on your graphics card, on card and memory, or is too big.

![The Local models screen in Stjarna, with the size of each model and how it fits this PC](/blog/local-models.webp)

## What the names mean

**9B, 14B, 30B** is the number of parameters, in billions. More usually means smarter and slower.

**Q4_K_M, IQ3_XS** say how far the model was squeezed. Q4 is the usual choice. Q3 is smaller and a bit worse. Below that you notice it. A large model at Q3 often beats a small one at Q8.

**A3B** in a name means it is a mixture of experts. It uses only about 3 billion parameters per word, so it stays quick even in normal memory.

**GGUF** is the file type for home computers.

## No graphics card?

It still works. A 9B model runs on the processor with 16 GB of memory, but slowly. For long texts, [a free API key](/blog/free-ai-api-keys) is nicer to use.

## Start one

1. [Download Stjarna](/download).
2. Open Settings, then Models, then Local models, and click Get the engine.
3. Click Download next to a model, then Chat.

The box at the top searches all of Hugging Face. You can also paste a name such as `qwen3.5:9b`.

## Is a local model as good as Claude or GPT?

No. The largest models from the big companies are still better at hard problems and long code. Local models are good for writing, summaries, questions about your own files and small scripts. What you get in return is privacy, no limits and no bill.

If you want one with fewer refusals, read [what an abliterated model is](/blog/what-is-an-abliterated-model).
