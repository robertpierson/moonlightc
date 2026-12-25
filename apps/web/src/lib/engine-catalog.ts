// Models offered for MoonlightC's own engine. Each name is one the engine downloads directly (Ollama's library or
// Hugging Face). Sizes and whether a model fits are read live, not kept here. Checked Dec 25, 2026.
export interface CatalogModel {
  name: string;
  title: string;
  about: string;
  license: string;
}

export const ENGINE_CATALOG: CatalogModel[] = [
  { name: "qwen3.5:9b", title: "Qwen 3.5 9B", about: "Fast everyday model that fits most graphics cards.", license: "Apache 2.0" },
  { name: "muse-glimmer-1.5:30b", title: "Muse Glimmer 1.5 30B", about: "Larger model with a long memory for documents.", license: "Apache 2.0" },
];

/** Shown only after the person turns on the section: fewer safety limits, for adults. Never a default. */
export const ABLITERATED_CATALOG: CatalogModel[] = [
  { name: "huihui_ai/qwen3.5-abliterated:9b", title: "Qwen 3.5 9B abliterated (huihui_ai)", about: "Small and fast. Fits a 12 GB graphics card.", license: "Apache 2.0" },
  {
    name: "hf.co/Abiray/Muse-Glimmer-1.5-30B-Uncensored-abliterated-i1-GGUF:Q4_K_M",
    title: "Muse Glimmer 1.5 30B abliterated (Abiray)",
    about: "Larger and slower. Needs about 18 GB across graphics card and memory.",
    license: "Apache 2.0",
  },
  { name: "huihui_ai/qwen3-abliterated:14b", title: "Qwen 3 14B abliterated (huihui_ai)", about: "Middle size. Smarter than 9B and still fits a 12 GB card.", license: "Apache 2.0" },
  { name: "huihui_ai/gemma-4-abliterated:12b", title: "Gemma 4 12B abliterated (huihui_ai)", about: "Good writer, sees pictures. Fits a 12 GB card.", license: "Gemma terms" },
  { name: "huihui_ai/Qwen3.6-abliterated:35b", title: "Qwen 3.6 35B abliterated (huihui_ai)", about: "Large mixture-of-experts model. Uses graphics card and memory together.", license: "Apache 2.0" },
  { name: "huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q3_K_XL", title: "Qwen4 35B-A3B abliterated (huihui_ai)", about: "Biggest here. Needs about 32 GB across graphics card and memory.", license: "Check the model card" },
];
