export function sum(rows: readonly (readonly number[])[]): number {
  let total = 0;
  for (const row of rows) {
    for (const value of row) total += value;
  }
  let index = 0;
  while (index < rows.length) index += 1;
  return total + index;
}
