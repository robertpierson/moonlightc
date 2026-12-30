/**
 * Whether drawing this Mermaid diagram could fetch something from another site: a picture in a node, or an address in
 * its styles. Every such address needs "//" or "https:", so this looks for those and for any way to spell them in code
 * (backslashes, HTML and Mermaid entities). A harmless diagram that trips it just waits for a press.
 */
export function reachesOut(chart: string) {
  // Browsers ignore line breaks and tabs inside an address, and Mermaid drops comment lines before it reads the rest.
  const packed = chart.replace(/^\s*%%(?!\{).*$/gm, "").replace(/\\n|\s/g, "");
  return /\/\/|https?:|\\|@import/i.test(packed) || /&#?\w|#(?!quot;)(?:\d+|[a-z]+);/i.test(chart);
}
