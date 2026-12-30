---
title: Free AI API keys, and how to use them in one app
description: Google Gemini, Groq, Cerebras, Mistral, NVIDIA, Cohere and OpenRouter give out free API keys. Where to get each one, what the catch is, and how to combine them.
date: 2026-12-30
image: /blog/free-key.webp
---

Several AI companies let you use their models for free with an API key. The quickest is Google Gemini: sign in with a Google account, click Create API key, and copy it. An API key is a long password that lets an app use the AI for you.

## Where to get a free key

| Company | Where | Good to know |
| --- | --- | --- |
| Google Gemini | [aistudio.google.com](https://aistudio.google.com/app/apikey) | Start here. Sees pictures and reads long files |
| Groq | [console.groq.com](https://console.groq.com/keys) | Very fast answers from open models |
| Cerebras | [cloud.cerebras.ai](https://cloud.cerebras.ai) | Also very fast |
| Mistral | [console.mistral.ai](https://console.mistral.ai/api-keys) | Turn on the free mode first |
| NVIDIA | [build.nvidia.com](https://build.nvidia.com/settings/api-keys) | Many open models to try |
| Cohere | [dashboard.cohere.com](https://dashboard.cohere.com/api-keys) | Trial keys, not for commercial use |
| OpenRouter | [openrouter.ai](https://openrouter.ai/settings/keys) | One key. Free models have "free" in their name |

## What is the catch?

**Limits.** Each company allows a certain number of messages per minute and per day. The numbers change often, so look at the company's own page. For one person chatting, one or two keys are usually enough.

**Your messages.** On many free plans, the company may use what you send to improve its models. Don't send private or work secrets. Use a paid key or [a model on your own PC](/blog/best-local-ai-for-your-graphics-card) for those.

**The best models cost money.** Free plans rarely include a company's largest model.

## Use all of them as one

Hitting a limit in the middle of something is the annoying part. Stjarna gets around it by joining your free keys.

1. [Download Stjarna](/download) and open it.
2. On the first screen, open Google AI Studio with the link, create a key and paste it. Click Connect.
3. Add more keys under Settings, then Models.
4. Pick Free in the model menu.

![The first screen of Stjarna, with three steps to a free Google key](/blog/free-key.webp)

Every message goes to one of your free models. When one is at its limit, the next one answers. You don't have to do anything.

## Keep your keys safe

- Never post a key or put it in code you share. Anyone who has it can use it as you.
- If one gets out, delete it on the company's page and create a new one.
- If you add a card later, set a spending limit on the company's page the same day.

Stjarna saves keys on your computer and sends each one only with your messages to that company.

## No key at all

You can also run a model on your own computer. It costs nothing per message and has no limit. [See what your graphics card can run](/blog/best-local-ai-for-your-graphics-card).
