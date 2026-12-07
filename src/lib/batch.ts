/**
 * Sorts uploaded media items from smallest byte size to largest
 * so lower-size posts/reels are assigned to earlier sequence frames first.
 */
export function sortByFileSizeAsc<T extends { size: number; name: string }>(
  items: readonly T[]
): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        a.item.size - b.item.size ||
        a.item.name.localeCompare(b.item.name) ||
        a.index - b.index
    )
    .map((entry) => entry.item);
}
