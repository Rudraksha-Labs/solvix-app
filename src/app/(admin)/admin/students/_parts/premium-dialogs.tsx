"use client";

import { useState, type ReactNode, type SubmitEvent } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import { TextField } from "@/components/form/text-field";
import { entriesToObject, type EntrySchema } from "@/lib/entry";
import { fieldMessages } from "@/lib/forms/accounts";
import {
  changePremiumEndForm,
  DECISION_REASON_MAX,
  endPremiumForm,
  turnPremiumOnForm,
} from "@/lib/forms/premium";
import { monthsWords, PERIOD_MONTHS } from "@/lib/forms/settings";
import { addNepalMonths, dateWords, nepalDate } from "@/lib/time";

import table from "../../consultancies/_parts/consultancies.module.css";
import { Refusal } from "../../consultancies/_parts/details-fields";
import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import requests from "../../requests/_parts/requests.module.css";
import { changePremiumEndAction, endPremiumAction, turnPremiumOnAction } from "../[id]/actions";
import type { StudentPremium } from "./premium";
import { changedSaid, endedSaid, turnedOnSaid } from "./words";

/**
 * The dialogs of a Student's Premium (stories 185 and 186; prototype: One Student): turning it
 * on with the Tier, the length (the default from Settings) and a note; moving its end to another
 * day; ending it today. Each is checked here first with the server's own schema, and nothing is
 * sent while it is wrong. A reason or a note is always asked.
 */

type DialogProps = { readonly premium: StudentPremium; readonly onClose: () => void };

/** Check a form with the server's schema; field messages, or none when it may be sent. */
export type Checked = {
  readonly errors: Readonly<Record<string, string | undefined>>;
  readonly submit: (event: SubmitEvent<HTMLFormElement>) => void;
};

export function useChecked(schema: EntrySchema, send: (data: FormData) => void): Checked {
  const [errors, setErrors] = useState<Readonly<Record<string, string | undefined>>>({});
  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const found = fieldMessages(schema, entriesToObject(data.entries()));
    setErrors(found);
    if (Object.keys(found).length === 0) send(data);
  };
  return { errors, submit };
}

export function Footer({
  form,
  label,
  pending,
  danger = false,
  onClose,
}: Readonly<{
  form: string;
  label: string;
  pending: boolean;
  danger?: boolean;
  onClose: () => void;
}>): ReactNode {
  return (
    <>
      <Button variant="ghost" small onClick={onClose} disabled={pending}>
        Cancel
      </Button>
      <Button
        variant={danger ? "danger" : "ink"}
        small
        type="submit"
        form={form}
        disabled={pending}
      >
        {label}
      </Button>
    </>
  );
}

export const closeWhen =
  (onClose: () => void) =>
  (_answer: unknown, ok: boolean): void => {
    if (ok) onClose();
  };

export function openChange(onClose: () => void) {
  return (open: boolean): void => {
    if (!open) onClose();
  };
}

function LengthFields({ premium }: Readonly<{ premium: StudentPremium }>): ReactNode {
  const [months, setMonths] = useState(String(premium.defaultMonths));
  const now = new Date();
  return (
    <>
      <div className={requests["field"]}>
        <label htmlFor="tp-tier">Tier</label>
        <select id="tp-tier" name="tierRank" className={requests["select"]} defaultValue="1">
          {premium.tiers.map((tier) => (
            <option key={tier.rank} value={String(tier.rank)}>
              {tier.name}
            </option>
          ))}
        </select>
      </div>
      <div className={requests["field"]}>
        <label htmlFor="tp-len">Length of the Premium Period</label>
        <select
          id="tp-len"
          name="months"
          className={requests["select"]}
          value={months}
          onChange={(event) => {
            setMonths(event.currentTarget.value);
          }}
        >
          {PERIOD_MONTHS.map((length) => (
            <option key={length} value={String(length)}>
              {monthsWords(length)}
            </option>
          ))}
        </select>
      </div>
      <output className={requests["out"]} htmlFor="tp-len" aria-live="polite">
        Today, {dateWords(now)}, to {dateWords(addNepalMonths(now, Number(months)))}
      </output>
    </>
  );
}

export function TurnOnDialog({ premium, onClose }: Readonly<DialogProps>): ReactNode {
  const action = useAdminAction(
    turnPremiumOnAction,
    (a) => turnedOnSaid(premium.name, a),
    closeWhen(onClose),
  );
  const checked = useChecked(turnPremiumOnForm.schema, action.send);
  const label = action.pending ? "Turning on…" : "Turn Premium on";
  return (
    <Dialog
      open
      onOpenChange={openChange(onClose)}
      title={`Turn Premium on for ${premium.name}`}
      footer={<Footer form="turn-on" label={label} pending={action.pending} onClose={onClose} />}
    >
      <form id="turn-on" className={table["form"]} noValidate onSubmit={checked.submit}>
        <input type="hidden" name="studentId" value={premium.studentId} />
        <LengthFields premium={premium} />
        <TextArea
          id="tp-note"
          name="note"
          label="Note"
          rows={2}
          maxLength={DECISION_REASON_MAX}
          error={checked.errors["note"]}
          aria-describedby="tp-note-hint"
        />
        <span id="tp-note-hint" className={table["hint"]}>
          Why Premium is turned on without a Premium Request, such as “Paid in cash at the office.”
        </span>
        <Refusal text={action.refusal} />
      </form>
    </Dialog>
  );
}

function EndDateFields({
  premium,
  endsAt,
  errors,
}: Readonly<{
  premium: StudentPremium;
  endsAt: Date;
  errors: Readonly<Record<string, string | undefined>>;
}>): ReactNode {
  return (
    <>
      <input type="hidden" name="studentId" value={premium.studentId} />
      <TextField
        id="ed-date"
        name="endsOn"
        type="date"
        label="New end date"
        defaultValue={nepalDate(endsAt)}
        min={nepalDate(new Date())}
        error={errors["endsOn"]}
      />
      <TextArea
        id="ed-reason"
        name="reason"
        label="Reason"
        rows={2}
        maxLength={DECISION_REASON_MAX}
        error={errors["reason"]}
        aria-describedby="ed-reason-hint"
      />
      <span id="ed-reason-hint" className={table["hint"]}>
        Kept in the history of actions.
      </span>
    </>
  );
}

export function ChangeEndDialog({
  premium,
  endsAt,
  onClose,
}: Readonly<DialogProps & { endsAt: Date }>): ReactNode {
  const action = useAdminAction(changePremiumEndAction, changedSaid, closeWhen(onClose));
  const checked = useChecked(changePremiumEndForm.schema, action.send);
  const label = action.pending ? "Changing…" : "Change the end date";
  return (
    <Dialog
      open
      onOpenChange={openChange(onClose)}
      title="Change the end date"
      footer={<Footer form="end-date" label={label} pending={action.pending} onClose={onClose} />}
    >
      <p>
        {premium.name}&apos;s Premium Period ends on <b>{dateWords(endsAt)}</b>.
      </p>
      <form id="end-date" className={table["form"]} noValidate onSubmit={checked.submit}>
        <EndDateFields premium={premium} endsAt={endsAt} errors={checked.errors} />
        <Refusal text={action.refusal} />
      </form>
    </Dialog>
  );
}

export function EndEarlyDialog({ premium, onClose }: Readonly<DialogProps>): ReactNode {
  const action = useAdminAction(
    endPremiumAction,
    (a) => endedSaid(premium.name, a),
    closeWhen(onClose),
  );
  const checked = useChecked(endPremiumForm.schema, action.send);
  const label = action.pending ? "Ending…" : "End Premium today";
  return (
    <Dialog
      open
      onOpenChange={openChange(onClose)}
      title={`End ${premium.name}'s Premium today?`}
      footer={
        <Footer form="end-early" label={label} pending={action.pending} danger onClose={onClose} />
      }
    >
      <p>
        {premium.name} goes back to {premium.freeTier} at once and loses {premium.tierNow.name}{" "}
        until they pay again. Their Results are kept.
      </p>
      <form id="end-early" className={table["form"]} noValidate onSubmit={checked.submit}>
        <input type="hidden" name="studentId" value={premium.studentId} />
        <TextArea
          id="ee-reason"
          name="reason"
          label="Reason"
          rows={2}
          maxLength={DECISION_REASON_MAX}
          error={checked.errors["reason"]}
        />
        <Refusal text={action.refusal} />
      </form>
    </Dialog>
  );
}
