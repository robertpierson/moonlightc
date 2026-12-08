import { describe, expect, it } from "vitest";
import { blockText } from "./claude-code";
import { findLocalUrl, localUrl } from "./local-preview";

describe("local preview addresses", () => {
  it("accepts this computer's sites only", () => {
    expect(localUrl("5173")).toBe("http://localhost:5173/");
    expect(localUrl("localhost:3000/about")).toBe("http://localhost:3000/about");
    expect(localUrl("http://0.0.0.0:8080")).toBe("http://localhost:8080/");
    expect(localUrl("http://127.0.0.1:5000/")).toBe("http://127.0.0.1:5000/");
    expect(localUrl("https://example.com")).toBeUndefined();
    expect(localUrl("http://localhost.evil.com:80")).toBeUndefined();
    expect(localUrl("javascript:alert(1)")).toBeUndefined();
    expect(localUrl("http://localhost:11434")).toBeUndefined(); // the local AI models, not a site
    expect(localUrl("http://127.0.0.1:3100/app", "http://127.0.0.1:3100")).toBeUndefined(); // MoonlightC itself
  });

  it("finds the address a dev server prints, also in Claude Code's tool results", () => {
    expect(findLocalUrl("  VITE v6 ready\n  ➜  Local:   http://localhost:5173/\n  ➜  Network: use --host")).toBe("http://localhost:5173/");
    expect(findLocalUrl("Open (http://localhost:3000).")).toBe("http://localhost:3000/");
    expect(findLocalUrl("nothing here, see https://vercel.com")).toBeUndefined();
    const text = blockText([{ type: "tool_result", content: [{ type: "text", text: "> next dev\n  - Local:        http://localhost:3001" }] }]);
    expect(findLocalUrl(text)).toBe("http://localhost:3001/");
  });
});
