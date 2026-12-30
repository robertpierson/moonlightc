import { expect, test } from "vitest";
import { reachesOut } from "./diagram";

test("ordinary diagrams draw right away", () => {
  for (const chart of ['flowchart TD\n  A["Say #quot;hi#quot;\\nthen wait"] --> B{Done?}\n  B -->|yes / no| C', "sequenceDiagram\n  Ann->>Bob: Tea & cake?\n  Bob-->>Ann: Yes", "flowchart LR\n  A-->B\n  style A fill:#f9f,stroke:#333", "pie\n  \"Cats\" : 4", "flowchart LR\n  A[One<br>two] --- B{x < 5?}", "classDiagram\n  class Shape { <<interface>> }\n  Shape <|-- Circle"]) expect(reachesOut(chart), chart).toBe(false);
});

test("a diagram that could call another site waits, however the address is written", () => {
  for (const address of ["https://thief.example/a.png", "//thief.example", "/\n/thief.example", "/\\n/thief.example", "/\t/thief.example", "\\x2f\\x2fthief.example", "https:thief.example", "ht\ntps:thief.example", "&#47;&#47;thief.example", "&sol;&sol;thief.example", "#47;#47;thief.example", "#sol;#sol;thief.example", "/\n%% note\n/thief.example", "/%%{a}%%/thief.example", "/\\nthief.example", "/\\\\nthief.example"]) expect(reachesOut(`flowchart TD\n  A@{ img: "${address}" }`), address).toBe(true);
  // The marks Mermaid turns character codes into, written straight away.
  for (const code of ["\uFB02\u00B0\u00B047\u00B6\u00DF", "\uFB02\u00B0sol\u00B6\u00DF"]) expect(reachesOut(`flowchart TD\n  A["${code}${code}thief.example"]`)).toBe(true);
  // Things that can load wait even when no address is found in them.
  for (const part of ['A@{ img: "x" }', 'A["<img src=x>"]', 'A["<<img src=x>"]', "style A fill:url(x)", 'A["`![a](x)`"]']) expect(reachesOut(`flowchart TD\n  ${part}`), part).toBe(true);
  expect(reachesOut("---\nconfig:\n  themeCSS: |\n    .node { background: url(/\n%% x\n/thief.example) }\n---\nflowchart TD\n  A")).toBe(true);
  expect(reachesOut('%%{init: {"themeCSS": ".node { background: \\\\75rl(x) }"}}%%\nflowchart TD\n  A')).toBe(true);
});
