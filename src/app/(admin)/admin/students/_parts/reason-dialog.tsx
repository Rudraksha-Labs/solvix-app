"use client";

import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button, type ButtonVariant } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import type { EntrySchema } from "@/lib/entry";
import type { FormState } from "@/lib/entry/server";
import { DECISION_REASON_MAX } from "@/lib/forms/premium";

import table from "../../consultancies/_parts/consultancies.module.css";
import { Refusal } from "../../consultancies/_parts/details-fields";
import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import { closeWhen, Footer, openChange, useChecked } from "./premium-dialogs";
import type { Said } from "./student-words";

/**
 * The pieces of the changes an Admin makes to one Student (stories 187 to 189 and 191): a button
 * that opens its dialog, and a dialog asking for a reason kept in the history of actions (the
 * confirmation before anything is taken away). Each form is checked here first with the server's
 * own schema; nothing is sent while it is wrong.
 */

export type Student = { readonly id: string; readonly name: string };

type Action<R> = (previous: FormState<R>, data: FormData) => Promise<FormState<R>>;

/** A button that opens a dialog, which closes itself with the function it is given. */
export function Opener({
  variant,
  icon,
  label,
  dialog,
}: Readonly<{
  variant: ButtonVariant;
  icon: ReactNode;
  label: string;
  dialog: (close: () => void) => ReactNode;
}>): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant={variant}
        small
        onClick={() => {
          setOpen(true);
        }}
      >
        {icon}
        {label}
      </Button>
      {open
        ? dialog(() => {
            setOpen(false);
          })
        : null}
    </>
  );
}

export type ReasonDialogProps<R> = {
  readonly id: string;
  readonly title: string;
  readonly body: ReactNode;
  readonly label: string;
  readonly danger?: boolean;
  readonly student: Student;
  readonly schema: EntrySchema;
  readonly action: Action<R>;
  readonly wordsOf: (answer: R) => Said;
  readonly onClose: () => void;
};

export function ReasonDialog<R>(props: ReasonDialogProps<R>): ReactNode {
  const action = useAdminAction(props.action, props.wordsOf, closeWhen(props.onClose));
  const checked = useChecked(props.schema, action.send);
  return (
    <Dialog
      open
      onOpenChange={openChange(props.onClose)}
      title={props.title}
      footer={
        <Footer
          form={props.id}
          label={action.pending ? "Saving…" : props.label}
          pending={action.pending}
          danger={props.danger === true}
          onClose={props.onClose}
        />
      }
    >
      {props.body}
      <form id={props.id} className={table["form"]} noValidate onSubmit={checked.submit}>
        <input type="hidden" name="studentId" value={props.student.id} />
        <TextArea
          id={`${props.id}-reason`}
          name="reason"
          label="Reason"
          rows={2}
          maxLength={DECISION_REASON_MAX}
          error={checked.errors["reason"]}
          aria-describedby={`${props.id}-hint`}
        />
        <span id={`${props.id}-hint`} className={table["hint"]}>
          Kept in the history of actions.
        </span>
        <Refusal text={action.refusal} />
      </form>
    </Dialog>
  );
}
