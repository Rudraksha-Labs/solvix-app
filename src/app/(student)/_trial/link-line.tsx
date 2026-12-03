import { Clock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { waitingLine } from "../_components/trial-words";
import styles from "./trial.module.css";

/** One quiet line on Home while a Consultancy Link waits (story 25; prototype: Home). */
export function LinkLine({ consultancy }: Readonly<{ consultancy: string }>): ReactNode {
  return (
    <p className={styles["linkline"]}>
      <Clock aria-hidden="true" strokeWidth={2.4} />
      <span>
        {waitingLine(consultancy)} <Link href="/settings/consultancy">See it</Link>
      </span>
    </p>
  );
}
