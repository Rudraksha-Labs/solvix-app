"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button, ButtonLink } from "@/components/form/button";
import { TextField } from "@/components/form/text-field";
import type { ActionResult } from "@/lib/entry/server";
import { sectionPath } from "@/lib/forms/student-settings";

import styles from "./partner-code.module.css";
import { usePartnerCode, type SendCode } from "./use-partner-code";
import { acceptedWords, askLead, type TrialOffer } from "./words";

type Shown = (values: Record<string, never>) => Promise<ActionResult<unknown>>;

type AskProps = {
  readonly offer: TrialOffer | null;
  readonly send: SendCode;
  /** Records on the account that the pop-up was shown, so it never comes again. */
  readonly shown: Shown;
};

const FORM_ID = "partner-code-ask";
const CODE_FIELD = "pc-code";
const SETTINGS = sectionPath("consultancy");

/**
 * The Partner Code pop-up (story 3, decision 120; design system 10.7 `.code-ask`): on a new
 * Student's first arrival after creating the account, "Did a Consultancy send you?" with the
 * code, "Skip for now" and "Add the code" in one row. It is recorded as shown as soon as it
 * opens, so it never comes again whether the Student adds a code, skips, closes it or presses
 * Escape. A code is checked at once; a known one confirms the Consultancy's name.
 */
export function PartnerCodeAsk({ offer, send, shown }: Readonly<AskProps>): ReactNode {
  const [open, setOpen] = useState(true);
  const form = usePartnerCode(send, "ask");
  useEffect(() => {
    void shown({}).catch(() => undefined);
  }, [shown]);
  const close = (): void => {
    setOpen(false);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title="Did a Consultancy send you?"
      student
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        document.getElementById(CODE_FIELD)?.focus();
      }}
      footer={
        form.accepted === null ? (
          <AskButtons pending={form.pending} onSkip={close} />
        ) : (
          <DoneButtons onDone={close} />
        )
      }
    >
      {form.accepted === null ? (
        <AskForm form={form} offer={offer} onSettings={close} />
      ) : (
        <Accepted consultancy={form.accepted} offer={offer} />
      )}
    </Dialog>
  );
}

function AskForm({
  form,
  offer,
  onSettings,
}: Readonly<{
  form: ReturnType<typeof usePartnerCode>;
  offer: TrialOffer | null;
  onSettings: () => void;
}>): ReactNode {
  return (
    <form id={FORM_ID} className={styles["form"]} noValidate onSubmit={form.submit}>
      <p className={styles["lead"]}>{askLead(offer)}</p>
      <TextField
        id={CODE_FIELD}
        name="code"
        label="Partner Code"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={40}
        placeholder="For example HIMAL26"
        className={styles["code"]}
        error={form.problem === "" ? undefined : form.problem}
        aria-describedby="pc-hint"
      />
      <span id="pc-hint" className={styles["hint"]}>
        No code? Skip it. You can add one later in{" "}
        <Link href={SETTINGS} onClick={onSettings}>
          Settings
        </Link>
        .
      </span>
    </form>
  );
}

function Accepted({
  consultancy,
  offer,
}: Readonly<{ consultancy: string; offer: TrialOffer | null }>) {
  const words = acceptedWords(consultancy, offer);
  return (
    <div className={styles["accepted"]} role="status">
      <CircleCheck aria-hidden="true" strokeWidth={2.4} />
      <div>
        <b>{words.title}</b>
        <p>{words.line}</p>
      </div>
    </div>
  );
}

function AskButtons({ pending, onSkip }: Readonly<{ pending: boolean; onSkip: () => void }>) {
  return (
    <>
      <Button variant="ghost" onClick={onSkip}>
        Skip for now
      </Button>
      <Button type="submit" form={FORM_ID} disabled={pending}>
        {pending ? "Checking…" : "Add the code"}
      </Button>
    </>
  );
}

function DoneButtons({ onDone }: Readonly<{ onDone: () => void }>): ReactNode {
  return (
    <>
      <ButtonLink href={SETTINGS} variant="ghost" onClick={onDone}>
        See it in Settings
      </ButtonLink>
      <Button onClick={onDone}>Done</Button>
    </>
  );
}
