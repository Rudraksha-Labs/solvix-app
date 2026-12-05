"use client";

import { CalendarClock, CircleSlash, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { TierBadge } from "@/components/ui/tier-badge";
import { dateWords, nepalDaysBetween } from "@/lib/time";

import { ChangeEndDialog, EndEarlyDialog, TurnOnDialog } from "./premium-dialogs";
import type { StudentPremium } from "./premium";
import styles from "./student.module.css";

/**
 * A Student's Tier and Premium Period (stories 185 and 186; prototype: One Student, "Tier and
 * Premium Period"): the Tier now and, while paying, the dates and the days left, with "Change the
 * end date" and "End early"; otherwise "Turn Premium on". Each opens its dialog with a reason.
 */

type Open = "on" | "end" | "early" | null;

function daysLeftWords(endsAt: Date): string {
  const left = Math.max(0, nepalDaysBetween(new Date(), endsAt));
  return left === 1 ? "1 day left" : `${String(left)} days left`;
}

function Standing({ premium }: Readonly<{ premium: StudentPremium }>): ReactNode {
  const { paying } = premium;
  return (
    <div className={styles["standing"]}>
      <TierBadge tier={premium.tierNow} />
      {paying === null ? (
        <span className={styles["muted"]}>
          {premium.tierNow.trial ? "A Trial, not a Premium Period." : "No Premium Period."}
        </span>
      ) : (
        <>
          <span>
            {dateWords(paying.startsAt)} to <b>{dateWords(paying.endsAt)}</b>
          </span>
          <span className={styles["left"]}>
            <CalendarClock aria-hidden="true" strokeWidth={2.4} />
            {daysLeftWords(paying.endsAt)}
          </span>
        </>
      )}
    </div>
  );
}

function Actions({
  paying,
  onOpen,
}: Readonly<{ paying: boolean; onOpen: (open: Open) => void }>): ReactNode {
  const opens = (which: Open) => (): void => {
    onOpen(which);
  };
  if (!paying)
    return (
      <div className={styles["acts"]}>
        <Button variant="ink" small onClick={opens("on")}>
          <Sparkles aria-hidden="true" strokeWidth={2.4} />
          Turn Premium on
        </Button>
      </div>
    );
  return (
    <div className={styles["acts"]}>
      <Button variant="ghost" small onClick={opens("end")}>
        <CalendarClock aria-hidden="true" strokeWidth={2.4} />
        Change the end date
      </Button>
      <Button variant="danger" small onClick={opens("early")}>
        <CircleSlash aria-hidden="true" strokeWidth={2.4} />
        End early
      </Button>
    </div>
  );
}

export function PremiumCard({ premium }: Readonly<{ premium: StudentPremium }>): ReactNode {
  const [open, setOpen] = useState<Open>(null);
  const close = (): void => {
    setOpen(null);
  };
  return (
    <section className={styles["card"]} aria-labelledby="st-premium">
      <h2 id="st-premium">Tier and Premium Period</h2>
      <Standing premium={premium} />
      <Actions paying={premium.paying !== null} onOpen={setOpen} />
      {open === "on" ? <TurnOnDialog premium={premium} onClose={close} /> : null}
      {open === "end" && premium.paying !== null ? (
        <ChangeEndDialog premium={premium} endsAt={premium.paying.endsAt} onClose={close} />
      ) : null}
      {open === "early" ? <EndEarlyDialog premium={premium} onClose={close} /> : null}
    </section>
  );
}
