export function nested(rows: readonly (readonly (readonly number[])[])[]): number[] {
  return rows
    .map((row) => row.map((cells) => cells.map((cell) => [cell].map((x) => x + 1))))
    .flat(3);
}
