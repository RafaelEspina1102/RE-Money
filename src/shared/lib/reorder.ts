export type MoveDirection = "up" | "down";

/**
 * Returns `ids` with `id` swapped with its neighbour, or null if it can't move
 * (not found, or already first/last).
 */
export function moveInList(ids: number[], id: number, direction: MoveDirection): number[] | null {
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return null;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
