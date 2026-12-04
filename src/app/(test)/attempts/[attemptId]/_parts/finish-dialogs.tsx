"use client";

import type { ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";

import styles from "./frame.module.css";
import { useEnding } from "./ending";
import { LEAVE, SUBMIT } from "./words";

/**
 * Leaving and submitting (stories 79 and 81; prototype: the test frame). Each is one dialog with
 * its buttons in one row, the safe choice first (DS-18). Neither moves (11.4).
 */

type DialogState = { readonly open: boolean; readonly onOpenChange: (open: boolean) => void };

export function LeaveDialog({
  open,
  onOpenChange,
  onLeave,
}: Readonly<DialogState & { onLeave: () => void }>): ReactNode {
  const { leaveNote } = useEnding();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={LEAVE.title}
      student
      still
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {LEAVE.stay}
          </Button>
          <Button variant="danger" onClick={onLeave}>
            {LEAVE.leave}
          </Button>
        </>
      }
    >
      <p>
        <b>{LEAVE.timer}</b>
      </p>
      <p>{leaveNote}</p>
    </Dialog>
  );
}

type SubmitDialogProps = DialogState & {
  /** What is unanswered; empty where the summary says it instead. */
  readonly unanswered: string;
  /** In place of the line about unanswered questions: a Writing Test's words for each task. */
  readonly summary?: ReactNode;
  /** "Still flagged: 3, 7.", or empty when none is. */
  readonly flagged: string;
  readonly timeLeft: string;
  readonly pending: boolean;
  readonly onSubmit: () => void;
};

export function SubmitDialog(props: Readonly<SubmitDialogProps>): ReactNode {
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={SUBMIT.title}
      student
      still
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => {
              props.onOpenChange(false);
            }}
          >
            {SUBMIT.keep}
          </Button>
          <Button disabled={props.pending} onClick={props.onSubmit}>
            {SUBMIT.submit}
          </Button>
        </>
      }
    >
      {props.summary ?? null}
      {props.unanswered === "" ? null : (
        <p>
          <b>{props.unanswered}</b>
        </p>
      )}
      {props.flagged === "" ? null : <p>{props.flagged}</p>}
      <p className={styles["dialogLine"]}>
        {props.timeLeft} is left on the timer. {SUBMIT.final}
      </p>
    </Dialog>
  );
}
