import { Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { TIERS_PAGE } from "./tier-badge";
import styles from "./wrapped-piece.module.css";

/**
 * Locked items (design system 10.13): a thing the Student's Tier does not include, wrapped like
 * a present, never a dead end: a link to the Tiers page. The Tier it comes with is named from the
 * Settings by the caller (DS-9). An Express Mock Result never shows one.
 */

/** The bow over the ribbon. */
export function Bow(): ReactNode {
  return (
    <svg className={`${styles["bow"] ?? ""} hop-on-hover`} viewBox="0 0 48 36" aria-hidden="true">
      <path d="M24 18C16 4 4 4 4 12s8 12 20 6zM24 18c8-14 20-14 20-6s-8 12-20 6z" />
      <path d="M24 18l-8 15M24 18l8 15" fill="none" />
      <circle cx="24" cy="18" r="5" />
    </svg>
  );
}

/** "With Max": a 15 px lock and the words, as a link to the Tiers page. */
export function LockNote({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return (
    <Link className={styles["note"]} href={TIERS_PAGE}>
      <Lock aria-hidden="true" strokeWidth={2.8} />
      <span>{children}</span>
    </Link>
  );
}

/** A wrapped piece: its title, a line saying what it gives and with which Tier, and the bow. */
export function WrappedPiece({
  title,
  text,
}: Readonly<{ title: string; text: string }>): ReactNode {
  return (
    <Link className={styles["piece"]} href={TIERS_PAGE}>
      <b>{title}</b>
      <span>{text}</span>
      <Bow />
    </Link>
  );
}
