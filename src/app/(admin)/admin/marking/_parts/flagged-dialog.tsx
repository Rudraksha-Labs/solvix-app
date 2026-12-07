"use client";

import { CircleCheck } from "lucide-react";
import { useState, type ReactNode, type SubmitEvent } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import { entriesToObject } from "@/lib/entry";
import { fieldMessages } from "@/lib/forms/accounts";
import { bandText } from "@/lib/forms/band-tables";
import { BAND_REASON_MAX, changeBandForm, TASK_BANDS } from "@/lib/forms/marking";

import { Refusal } from "../../consultancies/_parts/details-fields";
import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import settings from "../../settings/settings.module.css";
import { changeBandAction, keepBandAction } from "../actions";
import { BandsTable } from "./bands-table";
import styles from "./marking.module.css";
import { MarkingText } from "./marking-text";
import type { MarkingShown } from "./shown";
import {
  AI_MARKING,
  changedSaid,
  flagWhy,
  keptSaid,
  markingTitle,
  refusalWords,
  seesLine,
} from "./words";

/**
 * A flagged Marking, opened (story 250; prototype: Admin, AI Marking, a flagged Marking): what
 * the Student already sees, why it was flagged, every marking side by side with the band given,
 * the task and the answer; then "Keep this band", or "Change the band" with the new band and a
 * reason the Student reads (checked here first with the server's own schema).
 */

type Answer =
  | { readonly ok: true; readonly from?: number; readonly to?: number }
  | { readonly ok: false; readonly reason: string }
  | { readonly problem: "not-found" };

const CHANGE_FORM = "change-band";

function saidOf(done: (answer: Extract<Answer, { ok: true }>) => ReturnType<typeof keptSaid>) {
  return (answer: Answer) => {
    if ("problem" in answer) return refusalWords("not-found");
    return answer.ok ? done(answer) : refusalWords(answer.reason);
  };
}

type Props = { readonly marking: MarkingShown; readonly onClose: () => void };

/** Keep and change, each through its admin action; the dialog closes when one is done. */
function useFlaggedActs({ marking, onClose }: Props) {
  const close = (_answer: unknown, ok: boolean): void => {
    if (ok) onClose();
  };
  const keep = useAdminAction(
    keepBandAction,
    saidOf(() => keptSaid(marking.student, marking.shown)),
    close,
  );
  const change = useAdminAction(
    changeBandAction,
    saidOf((answer) => changedSaid(marking.student, answer.to ?? marking.shown)),
    close,
  );
  return {
    keep,
    change,
    pending: keep.pending || change.pending,
    sendKeep: () => {
      const data = new FormData();
      data.set("markingId", marking.markingId);
      keep.send(data);
    },
  };
}

export function FlaggedDialog({ marking, onClose }: Props): ReactNode {
  const [changing, setChanging] = useState(false);
  const acts = useFlaggedActs({ marking, onClose });
  const footer =
    marking.read !== null ? null : (
      <Footer
        changing={changing}
        pending={acts.pending}
        onChange={setChanging}
        onKeep={acts.sendKeep}
      />
    );
  return (
    <Dialog
      open
      wide
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`${marking.student}: flagged Marking`}
      footer={footer}
    >
      <Facts marking={marking} />
      {changing ? <ChangeForm marking={marking} send={acts.change.send} /> : null}
      <Refusal text={acts.keep.refusal ?? acts.change.refusal} />
    </Dialog>
  );
}

function Facts({ marking }: Readonly<{ marking: MarkingShown }>): ReactNode {
  return (
    <div className={styles["dialog"]}>
      <p className={styles["sees"]} role="status">
        {seesLine(marking)}
      </p>
      <p>
        <b>{markingTitle(marking)}</b>. {flagWhy(marking)}.
      </p>
      <BandsTable marking={marking} />
      <p className={styles["note"]}>{AI_MARKING.estimate}</p>
      <ReadNote marking={marking} />
      <MarkingText marking={marking} title={`${marking.student}: the task and the answer`} />
    </div>
  );
}

function ReadNote({ marking }: Readonly<{ marking: MarkingShown }>): ReactNode {
  if (marking.read === null) return null;
  const by = marking.readBy ?? "an Admin";
  const words =
    marking.change === null
      ? `Kept at ${bandText(marking.band)} by ${by}.`
      : `Changed to ${bandText(marking.change.to)} by ${by}: ${marking.change.reason}`;
  return (
    <p className={styles["done"]}>
      <CircleCheck aria-hidden="true" strokeWidth={2.4} />
      <span>{words}</span>
    </p>
  );
}

type FooterProps = {
  readonly changing: boolean;
  readonly pending: boolean;
  readonly onChange: (changing: boolean) => void;
  readonly onKeep: () => void;
};

function Footer({ changing, pending, onChange, onKeep }: FooterProps): ReactNode {
  if (changing)
    return (
      <>
        <Button
          variant="ghost"
          small
          disabled={pending}
          onClick={() => {
            onChange(false);
          }}
        >
          {AI_MARKING.back}
        </Button>
        <Button variant="ink" small type="submit" form={CHANGE_FORM} disabled={pending}>
          {AI_MARKING.changeAndTell}
        </Button>
      </>
    );
  return (
    <>
      <Button
        variant="ghost"
        small
        disabled={pending}
        onClick={() => {
          onChange(true);
        }}
      >
        {AI_MARKING.change}
      </Button>
      <Button variant="ink" small disabled={pending} onClick={onKeep}>
        {AI_MARKING.keep}
      </Button>
    </>
  );
}

type Errors = Readonly<Record<string, string | undefined>>;

function BandSelect({
  shown,
  error,
}: Readonly<{ shown: number; error: string | undefined }>): ReactNode {
  return (
    <div className={styles["field"]}>
      <label htmlFor="fl-band">{AI_MARKING.newBand}</label>
      <select id="fl-band" name="band" className={settings["inp"]} defaultValue={bandText(shown)}>
        {TASK_BANDS.map((band) => (
          <option key={band}>{band}</option>
        ))}
      </select>
      {error === undefined ? null : <span role="alert">{error}</span>}
    </div>
  );
}

function ChangeForm({
  marking,
  send,
}: Readonly<{ marking: MarkingShown; send: (data: FormData) => void }>): ReactNode {
  const [errors, setErrors] = useState<Errors>({});
  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const found = fieldMessages(changeBandForm.schema, entriesToObject(data.entries()));
    setErrors(found);
    if (found["band"] === undefined && found["reason"] === undefined) send(data);
  };
  return (
    <form id={CHANGE_FORM} className={styles["form"]} noValidate onSubmit={submit}>
      <input type="hidden" name="markingId" value={marking.markingId} />
      <BandSelect shown={marking.shown} error={errors["band"]} />
      <TextArea
        id="fl-reason"
        name="reason"
        label={AI_MARKING.why}
        rows={3}
        maxLength={BAND_REASON_MAX}
        error={errors["reason"]}
        aria-describedby="fl-reason-hint"
      />
      <span id="fl-reason-hint" className={styles["note"]}>
        {AI_MARKING.whyHint}
      </span>
    </form>
  );
}
