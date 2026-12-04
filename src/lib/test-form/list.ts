/**
 * Changing a list without changing it in place (the form's work is never mutated, so React sees
 * each change): replace, insert, remove, move and copy an item by its place.
 */

export function replaceAt<T>(items: readonly T[], index: number, item: T): T[] {
  return items.map((existing, place) => (place === index ? item : existing));
}

export function changeAt<T>(items: readonly T[], index: number, change: (item: T) => T): T[] {
  return items.map((existing, place) => (place === index ? change(existing) : existing));
}

export function insertAt<T>(items: readonly T[], index: number, item: T): T[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}

export function removeAt<T>(items: readonly T[], index: number): T[] {
  return items.filter((_, place) => place !== index);
}

/** The item moved one place up (-1) or down (1); the list as it was at either end. */
export function moveAt<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const item = items[index];
  const target = index + by;
  if (item === undefined || target < 0 || target >= items.length) return [...items];
  return insertAt(removeAt(items, index), target, item);
}

/** A copy of the item placed just after it. */
export function copyAt<T>(items: readonly T[], index: number): T[] {
  const item = items[index];
  return item === undefined ? [...items] : insertAt(items, index + 1, structuredClone(item));
}
