"use client";

import { CircleCheck, Flag } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { bandText } from "@/lib/forms/band-tables";
import { whenWords } from "@/lib/time";

import { FlaggedDialog } from "./flagged-dialog";
import styles from "./marking.module.css";
import type { MarkingShown } from "./shown";
import { AI_MARKING, flagWhy, markingTitle, readLine } from "./words";

/**
 * The flagged Markings (story 250; prototype: Admin, AI Marking, Flagged): those to read, newest
 * first, each with why and the band the Student already sees; then those read, kept or changed,
 * by whom and when. Each opens with every marking side by side.
 */
export function FlaggedList({
  toRead,
  read,
  now,
}: Readonly<{
  toRead: readonly MarkingShown[];
  read: readonly MarkingShown[];
  now: Date;
}>): ReactNode {
  const [open, setOpen] = useState<MarkingShown | null>(null);
  return (
    <>
      <ToReadList toRead={toRead} now={now} onOpen={setOpen} />
      {read.length === 0 ? null : <ReadList read={read} now={now} onOpen={setOpen} />}
      {open === null ? null : (
        <FlaggedDialog
          marking={open}
          onClose={() => {
            setOpen(null);
          }}
        />
      )}
    </>
  );
}

type ListProps = {
  readonly now: Date;
  readonly onOpen: (marking: MarkingShown) => void;
};

function ToReadList({
  toRead,
  now,
  onOpen,
}: Readonly<ListProps & { toRead: readonly MarkingShown[] }>): ReactNode {
  if (toRead.length === 0)
    return (
      <p className={styles["empty"]}>
        <CircleCheck aria-hidden="true" strokeWidth={2.4} />
        {AI_MARKING.allRead}
      </p>
    );
  return (
    <ul className={styles["list"]} aria-label="Flagged Markings to read">
      {toRead.map((marking) => (
        <li key={marking.markingId}>
          <div className={styles["grow"]}>
            <b>{`${marking.student}, ${markingTitle(marking)}`}</b>
            <span>
              {`${whenWords(marking.markedAt, now)} · ${flagWhy(marking)} · The Student sees ${bandText(marking.shown)}`}
            </span>
          </div>
          <span className={styles["state"]} data-kind="warn">
            <Flag aria-hidden="true" strokeWidth={2.4} />
            {AI_MARKING.toRead}
          </span>
          <OpenButton marking={marking} onOpen={onOpen} again={false} />
        </li>
      ))}
    </ul>
  );
}

function OpenButton({
  marking,
  onOpen,
  again,
}: Readonly<{ marking: MarkingShown; onOpen: ListProps["onOpen"]; again: boolean }>) {
  const words = again ? AI_MARKING.openAgain : AI_MARKING.open;
  return (
    <Button
      variant={again ? "ghost" : "ink"}
      small
      aria-label={`${words}: ${marking.student}, ${markingTitle(marking)}`}
      onClick={() => {
        onOpen(marking);
      }}
    >
      {words}
    </Button>
  );
}

function ReadList({
  read,
  now,
  onOpen,
}: Readonly<ListProps & { read: readonly MarkingShown[] }>): ReactNode {
  return (
    <>
      <h3 className={styles["sub"]}>{AI_MARKING.read}</h3>
      <ul className={styles["list"]} aria-label="Flagged Markings read">
        {read.map((marking) => (
          <li key={marking.markingId}>
            <div className={styles["grow"]}>
              <b>{`${marking.student}, ${markingTitle(marking)}`}</b>
              <span>{readLine(marking, marking.readBy ?? "an Admin", now)}</span>
            </div>
            <span className={styles["state"]} data-kind="ok">
              <CircleCheck aria-hidden="true" strokeWidth={2.4} />
              {marking.read?.state === "changed" ? "Changed" : "Kept"}
            </span>
            <OpenButton marking={marking} onOpen={onOpen} again />
          </li>
        ))}
      </ul>
    </>
  );
}
