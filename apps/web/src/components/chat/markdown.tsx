"use client";

import { code } from "@streamdown/code";
import { createMathPlugin } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import { useState, type ReactNode } from "react";
import { Streamdown, type Components, type MermaidErrorComponentProps } from "streamdown";
import { reachesOut } from "@/lib/diagram";
import "katex/dist/katex.min.css";
import "streamdown/styles.css";

const words = { code, math: createMathPlugin({ singleDollarTextMath: true }) };

// Drawing a diagram can load pictures too, so one with a web address in it waits for a press, like a picture does.
const pressed = new Set<string>();
const WAITS = "waits for a press";
const diagrams: typeof mermaid = {
  ...mermaid,
  getMermaid(config) {
    const real = mermaid.getMermaid(config);
    return {
      initialize: real.initialize,
      render: async (id, chart) => {
        if (reachesOut(chart) && !pressed.has(chart)) throw new Error(WAITS);
        return real.render(id, chart);
      },
    };
  },
};
const plugins = { ...words, mermaid: diagrams };

function NotDrawn({ chart, error, retry }: MermaidErrorComponentProps) {
  return (
    <div className="grid gap-2 p-3 text-sm">
      {error.includes(WAITS) ? (
        <button
          type="button"
          onClick={() => {
            pressed.add(chart);
            retry();
          }}
          className="justify-self-start text-left text-link underline underline-offset-4"
        >
          Show diagram (it can load things from the web)
        </button>
      ) : (
        <p>This diagram has a mistake in it, so it can&apos;t be drawn.</p>
      )}
      <pre className="overflow-x-auto whitespace-pre-wrap [overflow-wrap:anywhere]">{chart}</pre>
    </div>
  );
}
const drawing = { errorComponent: NotDrawn };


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

// <picture> and <source> could load another address than the one Picture shows, so only what is inside them stays.
const pictures = { img: Picture, picture: ({ children }: { children?: ReactNode }) => <>{children}</>, source: () => null } as object as Components;

/** `untrusted`: words that may come from someone else, like a look through your email. Diagrams stay code. */
export default function Markdown({ text, streaming, untrusted }: { text: string; streaming: boolean; untrusted?: boolean }) {
  return (
    <Streamdown plugins={untrusted ? words : plugins} components={pictures} mermaid={drawing} isAnimating={streaming} className="min-w-0 [&_:not(pre)>code]:[overflow-wrap:anywhere]">
      {text}
    </Streamdown>
  );
}
