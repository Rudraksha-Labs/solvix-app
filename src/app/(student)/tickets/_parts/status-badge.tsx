import type { ReactNode } from "react";

import { STATUS_WORDS, type TicketStatus } from "@/lib/forms/support";

import styles from "./tickets.module.css";

/**
 * A ticket's status as a word and a drawn shape, never colour alone (DS-4; design system 10.12
 * `.stb`): Open an open circle, In progress a half-filled circle, Resolved a ticked circle.
 */
function Shape({ status }: Readonly<{ status: TicketStatus }>): ReactNode {
  if (status === "resolved")
    return (
      <svg className={styles["shape"]} viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="currentColor" />
        <path
          d="m4.8 8.2 2.2 2.2 4.2-4.4"
          fill="none"
          className={styles["tick"]}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  return (
    <svg className={styles["shape"]} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      {status === "in-progress" ? (
        <path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" />
      ) : null}
    </svg>
  );
}

export function StatusBadge({ status }: Readonly<{ status: TicketStatus }>): ReactNode {
  return (
    <span className={styles["stb"]} data-s={status}>
      <Shape status={status} />
      {STATUS_WORDS[status]}
    </span>
  );
}
