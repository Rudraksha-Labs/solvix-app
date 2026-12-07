"use client";

import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TierBadge } from "@/components/ui/tier-badge";
import { bandText } from "@/lib/forms/band-tables";
import { whenWords } from "@/lib/time";

import { BandsTable } from "./bands-table";
import styles from "./marking.module.css";
import { MarkingText } from "./marking-text";
import type { MarkingShown, SampleShown } from "./shown";
import { AI_MARKING, taskName, tierShowed } from "./words";

/**
 * The random sample of recent Markings (story 251; prototype: Admin, AI Marking, A random sample):
 * each Attempt drawn this morning, its Writing band an estimate, opening to read as it was marked
 * with what the Student's Tier showed them.
 */
export function SampleList({
  sample,
  now,
}: Readonly<{ sample: readonly SampleShown[]; now: Date }>): ReactNode {
  const [open, setOpen] = useState<SampleShown | null>(null);
  if (sample.length === 0) return <p className={styles["empty"]}>{AI_MARKING.noSample}</p>;
  return (
    <>
      <ul className={styles["list"]} aria-label="Recent Markings">
        {sample.map((item) => (
          <SampleRow key={item.attemptId} item={item} now={now} onOpen={setOpen} />
        ))}
      </ul>
      {open === null ? null : (
        <SampleDialog
          item={open}
          now={now}
          onClose={() => {
            setOpen(null);
          }}
        />
      )}
    </>
  );
}

function SampleRow({
  item,
  now,
  onOpen,
}: Readonly<{ item: SampleShown; now: Date; onOpen: (item: SampleShown) => void }>) {
  return (
    <li>
      <div className={styles["grow"]}>
        <b>{`${item.student}, ${item.title}`}</b>
        <span>
          {`${whenWords(item.markedAt, now)} · Writing band ${bandText(item.band)}, an estimate`}
        </span>
      </div>
      <Button
        variant="ghost"
        small
        aria-label={`${AI_MARKING.readIt}: ${item.student}, ${item.title}`}
        onClick={() => {
          onOpen(item);
        }}
      >
        {AI_MARKING.readIt}
      </Button>
    </li>
  );
}

function SampleDialog({
  item,
  now,
  onClose,
}: Readonly<{ item: SampleShown; now: Date; onClose: () => void }>): ReactNode {
  const [first] = item.tasks;
  return (
    <Dialog
      open
      wide
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`${item.student}: ${item.title}`}
    >
      <div className={styles["dialog"]}>
        <p>
          {whenWords(item.markedAt, now)} ·{" "}
          {first === undefined ? null : <TierBadge tier={first.tier} />} · Writing band{" "}
          <b>{bandText(item.band)}</b> (an estimate; Task 2 counts twice as much as Task 1)
        </p>
        {item.tasks.map((task) => (
          <SampleTask key={task.markingId} task={task} student={item.student} />
        ))}
        <p className={styles["note"]}>{first === undefined ? "" : tierShowed(first.depth)}</p>
      </div>
    </Dialog>
  );
}

function SampleTask({
  task,
  student,
}: Readonly<{ task: MarkingShown; student: string }>): ReactNode {
  return (
    <section className={styles["dialog"]} aria-label={taskName(task.place)}>
      <h3>
        {taskName(task.place)}: {bandText(task.band)}
      </h3>
      <BandsTable marking={task} />
      <Comments task={task} />
      <MarkingText
        marking={task}
        title={`${student}, ${taskName(task.place)}: the task and the answer`}
      />
    </section>
  );
}

function Comments({ task }: Readonly<{ task: MarkingShown }>): ReactNode {
  const said = task.comments.flatMap((item) =>
    item.wentWrong.map((point) => ({ criterion: item.criterion, ...point })),
  );
  if (said.length === 0) return null;
  return (
    <>
      <h4>What the AI Provider found went wrong</h4>
      <ul className={styles["said"]}>
        {said.map((point, index) => (
          <li key={index}>
            <b>{point.criterion}.</b> {point.text}
            {point.quote === "" ? null : <blockquote>{`“${point.quote}”`}</blockquote>}
          </li>
        ))}
      </ul>
    </>
  );
}
