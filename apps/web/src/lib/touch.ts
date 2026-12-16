/** A phone or tablet: a finger, no mouse to hover with. */
export function isTouchOnly() {
  return typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse) and (hover: none)").matches;
}

/**
 * For a menu with a search box: on a phone, don't jump into the search box when it opens,
 * because the keyboard then covers most of the list people came to scroll.
 */
export function keepKeyboardDown(e: Event) {
  if (isTouchOnly()) e.preventDefault();
}
