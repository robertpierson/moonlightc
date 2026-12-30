---
title: What is an abliterated model?
description: Abliterated models are open AI models with their refusals removed by editing the weights. How it works, what gets worse, and when a normal model is the better choice.
date: 2026-12-30
---

An abliterated model is an open AI model that has been edited so it stops refusing. Nobody trains it again. Someone finds the part of the model that produces "I can't help with that" and removes it.

## How it works

In 2024, researchers looked inside 13 open chat models and found that refusing depends mostly on [one direction in the model's internal numbers](https://arxiv.org/abs/2406.11717). Take that direction away and the model no longer refuses. Add it and the model refuses even harmless requests.

To find it, you give the model two lists of questions: some it refuses and some it answers. You compare what happens inside. The difference is the direction. Then you change the weights so the model can't write in that direction any more. That edit is called abliteration.

## Abliterated, uncensored, jailbroken

People mix these words up.

- **Abliterated**: the weights were edited to remove refusals.
- **Uncensored**: often the same thing, but it can also mean the model was trained further on data without refusals.
- **Jailbroken**: nothing in the model changed. A clever prompt got around the refusal, until it doesn't.

## What gets worse

Removing one direction can touch other things. [A later comparison of several methods](https://arxiv.org/html/2512.13655v2) found that the loss depends on the model and the method. Good versions stay close to the original. Bad ones make more mistakes in maths and lose the thread in long chats.

An abliterated model also stops warning you. It will answer with full confidence when it should say it isn't sure. It knows nothing the original didn't know.

## Why people use them

Normal models refuse harmless things too. Common examples are crime fiction, questions about medicine and drugs, security work on your own systems, and history with ugly parts. On your own PC, there is also nobody else reading along.

They are for adults, and you are responsible for what you do with the answers. If you build something other people use, take a normal model.

## How to tell a good one

1. The page says which original model it comes from and under which license.
2. It gives numbers: how often it refuses now, and how far its answers moved from the original.
3. It comes as GGUF files, which run on home computers.
4. Other people downloaded it and wrote about it.

## Try one

Stjarna has a short list of them behind an 18+ switch, and shows which ones fit your computer. Start with one of these guides:

- [Abliterated Muse Glimmer 1.5](/blog/abliterated-muse-glimmer-1-5), good with a large graphics card
- [Abliterated Qwen4](/blog/abliterated-qwen4), good with a 12 GB card and 32 GB of memory
