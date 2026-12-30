// Letters, numbers, emoji and the signs diagrams are drawn with. Not in here: backslashes, percent signs, @, backticks,
// tildes (Mermaid turns ~x~ into <x>), invisible characters, and the marks Mermaid keeps character codes under.
const PLAIN = /^[\p{L}\p{N}\p{M}\p{Pd}\p{Extended_Pictographic}\uFE0F \t\r\n.,:;'"’“”()[\]{}<>|=+*?!_$&#/→]*$/u;

/**
 * Whether drawing this Mermaid diagram could fetch something from another site. It doesn't look for bad diagrams,
 * because Mermaid rewrites its text in too many ways to follow. It only lets through text that can't spell the address
 * of another site however pieces of it are cut out or decoded: that takes two slashes, a character code, or "https:".
 * Other diagrams, most of them harmless, wait for a press.
 */
export function reachesOut(chart: string) {
  const text = chart.replace(/<br\s*\/?>|<<\w+>>/gi, " ");
  if (!PLAIN.test(text) || text.split("/").length > 2) return true;
  // Character codes are &name; &#47 and #47; so these signs can't be in the same diagram.
  if ([";", "&", "#"].filter((c) => text.includes(c)).length > 1) return true;
  // Tags and codes without a semicolon can disappear with the letters in them, so "ht<x>tps:" would become "https:".
  if (/<[a-z!?/]|&\w/i.test(text)) return true;
  return /https?:/i.test(text.replace(/[^a-z:]/gi, ""));
}
