import type { ReactNode } from "react";

import { whenWords } from "@/lib/time";
import type { ImportRecord } from "@/modules/question-bank";

import styles from "./bank.module.css";
import { importCounts } from "./words";

/** The latest imports (story 214): when, by whom, the file chosen, and what came of it. */
export function RecentImports({
  imports,
  names,
  now,
}: Readonly<{
  imports: readonly ImportRecord[];
  names: ReadonlyMap<string, string>;
  now: Date;
}>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="im-recent">
      <h2 id="im-recent">Recent imports</h2>
      {imports.length === 0 ? (
        <p className={styles["hint"]}>Nothing has been imported yet.</p>
      ) : (
        <ul className={styles["files"]}>
          {imports.map((item) => (
            <li key={item.id}>
              <span className={styles["fileHead"]}>
                <b>{item.sourceName}</b>
                <span className={styles["hint"]}>
                  {whenWords(item.importedAt, now)}, by{" "}
                  {names.get(item.importedBy) ?? "a former Admin"}
                </span>
              </span>
              <span className={styles["hint"]}>{importCounts(item)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
