"use client";

import { ChevronRight } from "lucide-react";
import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

import styles from "./requests.module.css";

/**
 * The end of a waiting request's card (owner, 8 December 2026): its arrow, or "Opening…" at once
 * while the request's pop-up is on its way, so a press never looks like nothing happened.
 */
export function CardOpening(): ReactNode {
  const { pending } = useLinkStatus();
  if (!pending) return <ChevronRight aria-hidden="true" strokeWidth={2.4} />;
  return (
    <span className={styles["opening"]} role="status">
      Opening…
    </span>
  );
}
