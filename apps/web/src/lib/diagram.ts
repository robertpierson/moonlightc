/**
 * Whether drawing this Mermaid diagram could fetch something from another site: a picture in a node, or an address in
 * its styles. Every such address needs two slashes (browsers read a backslash as one) or "https:", so this looks for
 * those and for any way to spell them in code. It doesn't try to read the diagram the way Mermaid does: comments and
 * settings, which Mermaid cuts out or treats as styles, count too. A harmless diagram that trips it waits for a press.
 */
export function reachesOut(chart: string) {
  if (/%%/.test(chart) || /^\s*---/.test(chart)) return true;
  if (/&#?\w|#(?!quot;)(?:\d+|[a-z]+);/i.test(chart)) return true;
  // Browsers ignore line breaks and tabs inside an address. "\n" is a line break in some places and two letters in
  // others, so both readings are checked.
  const packed = chart.replace(/\s/g, "");
  return /[\\/]{2}|\\(?!n)|@import/i.test(packed) || /[\\/]{2}|https?:/i.test(packed.replaceAll("\\n", ""));
}
