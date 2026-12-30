import { expect, test } from "vitest";
import { reachesOut } from "./diagram";

test("ordinary diagrams draw right away", () => {
  for (const chart of ['flowchart TD\n  A["Say #quot;hi#quot;\\nthen wait"] --> B{Done?}\n  B -->|yes / no| C', "sequenceDiagram\n  Ann->>Bob: Tea & cake?\n  Bob-->>Ann: Yes", "flowchart LR\n  A-->B\n  style A fill:#f9f,stroke:#333", "pie\n  \"Cats\" : 4", "flowchart LR\n  A --- B"]) expect(reachesOut(chart), chart).toBe(false);
});

test("a diagram that could call another site waits, however the address is written", () => {
  for (const address of ["https://thief.example/a.png", "//thief.example", "/\n/thief.example", "/\\n/thief.example", "/\t/thief.example", "\\x2f\\x2fthief.example", "https:thief.example", "ht\ntps:thief.example", "&#47;&#47;thief.example", "&sol;&sol;thief.example", "#47;#47;thief.example", "#sol;#sol;thief.example", "/\n%% note\n/thief.example", "/%%{a}%%/thief.example", "/\\nthief.example", "/\\\\nthief.example"]) expect(reachesOut(`flowchart TD\n  A@{ img: "${address}" }`), address).toBe(true);
  expect(reachesOut("---\nconfig:\n  themeCSS: |\n    .node { background: url(/\n%% x\n/thief.example) }\n---\nflowchart TD\n  A")).toBe(true);
  expect(reachesOut('%%{init: {"themeCSS": ".node { background: \\\\75rl(x) }"}}%%\nflowchart TD\n  A')).toBe(true);
});
