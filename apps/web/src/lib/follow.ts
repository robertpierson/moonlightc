const NEAR = 80;
export const atEnd = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight < NEAR;

/**
 * Keeps new text in view while the reader is at the end. The browser reports a scroll one frame late, so text that
 * arrives in that frame would pull a reader who just scrolled up back down. Comparing with where the last look left
 * the page catches that.
 *
 * Answers draw a moment after their text arrives, so it keeps following until the page settles. Not longer: opening
 * something in an old answer shouldn't move the page. Returns how to stop.
 */
export function followEnd(end: HTMLElement | null, pinned: { current: boolean }, was: { current: number }) {
  const el = end?.closest<HTMLElement>(".overflow-y-auto");
  if (!end || !el) return;
  const follow = () => {
    if (el.scrollTop < was.current - 1 && !atEnd(el)) pinned.current = false;
    if (pinned.current) end.scrollIntoView({ block: "end" });
    was.current = el.scrollTop;
  };
  follow();
  const grows = new ResizeObserver(follow);
  if (end.parentElement) grows.observe(end.parentElement);
  const settled = setTimeout(() => grows.disconnect(), 1500);
  return () => (clearTimeout(settled), grows.disconnect());
}

/** Call on every scroll. Only moving up stops the following: text that grew since the last look is not the reader leaving. */
export function readerScrolled(el: HTMLElement, pinned: { current: boolean }, was: { current: number }) {
  if (atEnd(el)) pinned.current = true;
  else if (el.scrollTop < was.current - 1) pinned.current = false;
  was.current = el.scrollTop;
}
