const NEAR = 80;
export const atEnd = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight < NEAR;

/**
 * Keeps new text in view while the reader is at the end. The browser reports a scroll one frame late, so text that
 * arrives in that frame would pull a reader who just scrolled up back down. Comparing with where the last look left
 * the page catches that.
 */
export function followEnd(end: HTMLElement | null, pinned: { current: boolean }, was: { current: number }) {
  const el = end?.closest<HTMLElement>(".overflow-y-auto");
  if (!end || !el) return;
  if (el.scrollTop < was.current - 1 && !atEnd(el)) pinned.current = false;
  if (pinned.current) end.scrollIntoView({ block: "end" });
  was.current = el.scrollTop;
}
