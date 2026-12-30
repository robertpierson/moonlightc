/** The website's pages, in menu order. */
export const PAGES = [
  ["/", "Overview"],
  ["/models", "Models"],
  ["/remote", "Remote control"],
  ["/code", "Code"],
  ["/extension", "Chrome extension"],
  ["/course", "Course"],
  ["/download", "Download"],
] as const;

/** The few pages shown across the top on wide screens; the logo goes home and the rest sit under More. */
export const HEADER = PAGES.filter(([href]) => ["/models", "/code", "/remote", "/download"].includes(href));

/** Pages that aren't in the header, listed first under More. */
export const HEADER_REST = PAGES.filter(([href]) => href !== "/" && !HEADER.some(([h]) => h === href));

/** AI companies Stjarna connects to with a key. */
export const COMPANIES = ["Anthropic", "OpenAI", "Google Gemini", "xAI", "Mistral", "DeepSeek", "Groq", "Together AI", "Perplexity", "Cohere", "OpenRouter", "Azure OpenAI", "AWS Bedrock"];

/** Everything else, in the header's "More" drop-down. */
export const MORE = [
  ["/learn", "Learn"],
  ["/questions", "Questions"],
  ["https://github.com/robertpierson/stjarna/releases", "What's new"],
  ["https://github.com/robertpierson/stjarna", "Source code"],
  ["https://github.com/robertpierson/stjarna/issues/new", "Report a problem"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
] as const;

/** Where each part starts in public/demo/moonlightc-demo.mp4 (printed by scripts/demo/encode.mjs). */
export const DEMO_CHAPTERS = [
  { t: 0, label: "Ask anything" },
  { t: 5.6, label: "Set the effort" },
  { t: 16.5, label: "Put it on the calendar" },
  { t: 23.7, label: "Build an app" },
];

/**
 * The film's camera: [seconds, zoom, focus x, focus y] (focus as a share of the frame, 0.5 = middle). Between points it
 * eases. Timed from the recorder's marks: typing, the answer, the model menu, the code box and the finished app.
 */
export const DEMO_CAMERA: [number, number, number, number][] = [
  [0, 1, 0.5, 0.5],
  [0.4, 1, 0.5, 0.5],
  [1.1, 1.45, 0.62, 0.95],
  [2.0, 1.45, 0.62, 0.95],
  [2.8, 1, 0.5, 0.5],
  [5.7, 1, 0.5, 0.5],
  [6.5, 1.6, 0.42, 0.9],
  [11.2, 1.6, 0.42, 0.9],
  [12.0, 1, 0.5, 0.5],
  [16.6, 1, 0.5, 0.5],
  [17.4, 1.45, 0.95, 0.3],
  [22.3, 1.45, 0.95, 0.3],
  [23.1, 1, 0.5, 0.5],
  [34.1, 1, 0.5, 0.5],
];
