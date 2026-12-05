import type { ReactNode } from "react";

import styles from "./charts.module.css";

function Row({ row }: Readonly<{ row: readonly string[] }>): ReactNode {
  return (
    <tr>
      {row.map((cell, place) =>
        place === 0 ? (
          <th key={place} scope="row">
            {cell}
          </th>
        ) : (
          <td key={place}>{cell}</td>
        ),
      )}
    </tr>
  );
}

/**
 * A chart as a table (design system 10.21, `.tbl`): a header row, a row header for each line,
 * tabular figures. Scrolls in its own box on a narrow phone.
 */
export function DataTable({
  caption,
  head,
  rows,
}: Readonly<{
  caption: string;
  head: readonly string[];
  rows: readonly (readonly string[])[];
}>): ReactNode {
  return (
    <div className={styles["tableBox"]}>
      <table className={styles["table"]}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <Row key={index} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
