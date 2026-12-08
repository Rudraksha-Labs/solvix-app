import Link from "next/link";
import type { ReactNode } from "react";

import { RESULT } from "../words";
import styles from "./result.module.css";

/**
 * An Express Mock Result's note (story 120; decision 182): why there is no Band Score and the
 * way to the Tests, one to a line. An Admin's preview has no way to the Student's Tests.
 */
export function ExpressNote({ preview }: Readonly<{ preview: boolean }>): ReactNode {
  return (
    <p className={styles["note"]}>
      {RESULT.expressNote.map((line) => (
        <span key={line} className={styles["noteLine"]}>
          {line}
        </span>
      ))}
      {preview ? null : <Link href="/tests">{RESULT.openTests}</Link>}
    </p>
  );
}
