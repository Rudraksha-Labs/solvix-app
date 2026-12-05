import Link from "next/link";
import { useId, type ReactNode } from "react";

import { NO_FILTER, progressHref } from "@/lib/forms/progress";

import { PROGRESS } from "../_parts/words";
import styles from "./charts.module.css";

/** A card with nothing to show for these filters: it says so and offers to clear them (story 145). */
export function NoneCard({
  title,
  text,
  canClear,
  span = false,
}: Readonly<{ title: string; text: string; canClear: boolean; span?: boolean }>): ReactNode {
  const headingId = useId();
  return (
    <section
      className={`${styles["card"] ?? ""} enter`}
      data-span={span ? "" : undefined}
      aria-labelledby={headingId}
    >
      <h2 id={headingId}>{title}</h2>
      <None text={text} canClear={canClear} />
    </section>
  );
}

export function None({ text, canClear }: Readonly<{ text: string; canClear: boolean }>): ReactNode {
  return (
    <div className={styles["none"]}>
      <p>{text}</p>
      {canClear ? (
        <Link href={progressHref(NO_FILTER)} scroll={false} className={styles["link"]}>
          {PROGRESS.clear}
        </Link>
      ) : null}
    </div>
  );
}
