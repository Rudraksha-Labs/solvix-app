"use client";

import { Clock, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { TIERS_PAGE } from "@/components/ui/tier-badge";

import styles from "./trial.module.css";

function SeeTiers(): ReactNode {
  return (
    <Link href={TIERS_PAGE} className={styles["go"]}>
      See the Tiers
    </Link>
  );
}

/**
 * The line saying a Trial ended (story 29; design system 10.22, the banner shown once): a kind
 * line on the brand's soft ground, not a warning, with "See the Tiers" and "Dismiss". Once it has
 * been shown it is recorded seen, so it does not come back; the news stays in Notifications.
 */
export function TrialEnded({
  line,
  seen,
  onTiers = false,
}: Readonly<{
  line: string;
  seen: (input: Record<string, never>) => Promise<unknown>;
  /** Shown on the Tiers page itself, so "See the Tiers" is left out. */
  onTiers?: boolean;
}>): ReactNode {
  const [open, setOpen] = useState(true);
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    void seen({}).catch(() => undefined);
  }, [seen]);
  if (!open) return null;
  return (
    <div className={styles["ended"]} role="status">
      <Clock aria-hidden="true" strokeWidth={2.4} />
      <div className={styles["endedBody"]}>
        <span>{line}</span>
        {onTiers ? null : <SeeTiers />}
      </div>
      <button
        type="button"
        className={styles["close"]}
        aria-label="Dismiss"
        onClick={() => {
          setOpen(false);
        }}
      >
        <X aria-hidden="true" strokeWidth={3} />
      </button>
    </div>
  );
}
