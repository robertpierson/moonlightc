import { toast } from "sonner";

/**
 * One-click deletes get an Undo instead of a "Are you sure?" box: the item goes at once,
 * and the toast puts it back where it was.
 */
export function deletedToast(what: string, restore: () => void) {
  toast(`Deleted ${what}.`, { action: { label: "Undo", onClick: restore } });
}

/** `list` without the item, and a way to put it back at the same spot (skipped if it's already back). */
export function withoutItem<T>(list: T[], same: (x: T) => boolean) {
  const at = list.findIndex(same);
  const item = list[at];
  return {
    rest: list.filter((x) => !same(x)),
    putBack: (now: T[]) => (at < 0 || now.some(same) ? now : [...now.slice(0, at), item, ...now.slice(at)]),
  };
}
