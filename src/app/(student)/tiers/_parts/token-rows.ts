/** The most day tokens in one row of the Premium Period (story 150): 12 fit a 360 px phone. */
const ROW_MOST = 12;

/**
 * The days 0 to total − 1 in rows of near equal length, longer rows first, so the last row is
 * never a lone token.
 */
export function tokenRows(total: number): number[][] {
  const count = Math.ceil(total / ROW_MOST);
  const days = Array.from({ length: total }, (_, day) => day);
  return Array.from({ length: count }, (_, row) => {
    const start = row * Math.floor(total / count) + Math.min(row, total % count);
    const length = Math.floor(total / count) + (row < total % count ? 1 : 0);
    return days.slice(start, start + length);
  });
}
