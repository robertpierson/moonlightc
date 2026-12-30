import { expect, test } from "vitest";
import { reachesOut } from "./diagram";

test("ordinary diagrams draw right away", () => {
  for (const chart of [
    'flowchart TD\n  A["Say hi<br/>then wait"] --> B{Done?}\n  B -->|yes / no| C',
    "flowchart LR\n  A[Read] --> B[Write];\n  B --- C((Send));",
    "sequenceDiagram\n  Ann->>Bob: Tea & cake?\n  Bob-->>Ann: Yes, 5 – 6 o’clock 🍰",
    "flowchart LR\n  A-->B\n  style A fill:#f9f,stroke:#333",
    "classDiagram\n  class Shape { <<interface>> }\n  Shape <|-- Circle",
    'pie title Pets\n  "Cats" : 4',
  ])
    expect(reachesOut(chart), chart).toBe(false);
});

test("a diagram that could call another site waits, however the address is written", () => {
  const spellings = [
    "https://thief.example/a.png", "//thief.example", "/\n/thief.example", "/\\n/thief.example", "/\t/thief.example", "\\x2f\\x2fthief.example", "\\\\thief.example",
    "https:thief.example", "ht\ntps:thief.example", 'ht"tps:thief.example', "ht;tps:thief.example",
    "ht<x>tps:thief.example", "ht<x></x>tps:thief.example", "ht<<x>>tps:thief.example", "ht~x~tps:thief.example", "ht&ltx&gttps:thief.example",
    "&#47;&#47;thief.example", "&#47&#47thief.example", "&sol;&sol;thief.example", "#47;#47;thief.example", "#sol;#sol;thief.example",
    "\uFB02\u00B0\u00B047\u00B6\u00DF\uFB02\u00B0\u00B047\u00B6\u00DFthief.example", "%2f%2fthief.example", "/\u200B/thief.example", "/\u0001/thief.example",
    "/%%{a}%%/thief.example", "/\n%% note\n/thief.example", "/;/thief.example", "/<br/>/thief.example", "/\\nthief.example",
  ];
  for (const a of spellings)
    for (const chart of [`flowchart TD\n  A@{ img: "${a}" }`, `flowchart TD\n  A["${a}"]`, `flowchart TD\n  A["<img src='${a}'>"]`, `flowchart TD\n  A\n  style A fill:url(${a})`, `sequenceDiagram\n  participant A\n  properties A: {"class": "x", "src": "${a}"}`])
      expect(reachesOut(chart), chart).toBe(true);
});
