/** The website's pages, in menu order. The logo goes home. */
export const PAGES = [
  ["/features", "Features"],
  ["/download", "Download"],
  ["/blog", "Blog"],
  ["/contact", "Contact"],
] as const;

/** AI companies Stjarna connects to with a key. */
export const COMPANIES = ["Anthropic", "OpenAI", "Google Gemini", "xAI", "Mistral", "DeepSeek", "Groq", "Together AI", "Perplexity", "Cohere", "OpenRouter", "Azure OpenAI", "AWS Bedrock"];

/** Where each part starts in public/demo/stjarna-demo.mp4 (printed by scripts/demo/encode.mjs). */
export const DEMO_CHAPTERS = [
  { t: 0, label: "Ask anything" },
  { t: 5.6, label: "Set the effort" },
  { t: 16.5, label: "Plan the week" },
  { t: 23.7, label: "Build an app" },
];
