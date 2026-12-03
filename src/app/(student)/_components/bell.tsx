import { Bell as BellIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./student-frame.module.css";

/**
 * The bell's place beside the Tier badge (design system 10.16): the way to Notifications. Ticket
 * 11 adds the unread count on its corner and the "unread" words in its label.
 */
export function Bell(): ReactNode {
  return (
    <Link href="/notifications" className={styles["bell"]} aria-label="Notifications">
      <BellIcon aria-hidden="true" strokeWidth={2.4} />
    </Link>
  );
}
