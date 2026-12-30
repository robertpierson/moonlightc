"use client";

import { code } from "@streamdown/code";
import { createMathPlugin } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import { useState } from "react";
import { Streamdown, type Components } from "streamdown";
import "katex/dist/katex.min.css";
import "streamdown/styles.css";

const words = { code, math: createMathPlugin({ singleDollarTextMath: true }) };
const plugins = { ...words, mermaid };

/**
 * A picture on the web loads only when you press it. Its address is written by the AI, and an email or a page the AI
 * read could have talked it into putting private words in there, which loading the picture would send.
 */
function Picture({ src, alt }: Record<string, unknown>) {
  const [show, setShow] = useState(false);
  if (typeof src !== "string") return null;
  const about = typeof alt === "string" ? alt : "";
  if (show || /^(?:data:image\/|blob:)/i.test(src))
    // eslint-disable-next-line @next/next/no-img-element -- any address, any size
    return <img src={src} alt={about} referrerPolicy="no-referrer" className="max-w-full rounded-lg" />;
  return (
    <button type="button" onClick={() => setShow(true)} className="text-left break-all text-link underline underline-offset-4">
      Show picture{about && `: ${about}`} ({src})
    </button>
  );
}

const pictures = { img: Picture } as Components;

/** `untrusted`: words that may come from someone else, like a look through your email. Diagrams stay code, because they can load pictures too. */
export default function Markdown({ text, streaming, untrusted }: { text: string; streaming: boolean; untrusted?: boolean }) {
  return (
    <Streamdown plugins={untrusted ? words : plugins} components={pictures} isAnimating={streaming} className="min-w-0 [&_:not(pre)>code]:[overflow-wrap:anywhere]">
      {text}
    </Streamdown>
  );
}
