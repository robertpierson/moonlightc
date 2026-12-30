/**
 * Whether drawing this Mermaid diagram could fetch something from another site. A diagram draws by itself only when
 * it has nothing that can load (a picture shape, an HTML tag, a style with a file in it) and also no address. A leak
 * needs both, so getting around one check isn't enough. Anything Mermaid rewrites before it reads the rest (comments,
 * settings, character codes) counts too, because that could put either one together. Other diagrams wait for a press.
 */
export function reachesOut(chart: string) {
  // Comments, settings, HTML and Mermaid character codes, and the marks Mermaid keeps those codes under.
  if (/%%|^\s*---|&#?\w|#(?!quot;)(?:\d+|[a-z]+);|\uFB02\u00B0|\u00B6\u00DF/i.test(chart)) return true;
  // Things that can load. <br> and class diagrams' <<interface>> can't.
  if (/@\s*\{|<(?!br\s*\/?>)[a-z!?/]|!\[|@import|(?:url|image|image-set|src)\s*\(/i.test(chart.replace(/<<\w+>>/g, " "))) return true;
  // Addresses need two slashes (browsers read a backslash as one) or "https:", and may have line breaks inside. "\n"
  // is a line break in some places and two letters in others, so both readings are checked.
  const packed = chart.replace(/\s/g, "");
  return /[\\/]{2}|\\(?!n)/.test(packed) || /[\\/]{2}|https?:/i.test(packed.replaceAll("\\n", ""));
}
