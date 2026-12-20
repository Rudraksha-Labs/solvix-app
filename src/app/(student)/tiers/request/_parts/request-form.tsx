"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode, type SyntheticEvent } from "react";

import { Button } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import type { ActionResult } from "@/lib/entry/server";
import { REQUEST_NOTE_MAX } from "@/lib/forms/premium";

import type { PaidChoice, TierChoice, UpgradeShown } from "../../_parts/request-view";
import { Choices, ProofField, Rejected, UpgradeBox } from "./fields";
import { proofProblem, sendProof, slowDownWords } from "./proof";
import styles from "./request.module.css";
import { Ticket } from "./ticket";

/**
 * The Premium Request form (stories 155 and 156; prototype: Premium Request, the form and the
 * upgrade): choose the Tier you paid for (or, for the upgrade, Max is fixed with the sum), attach
 * the proof, add a note if you like, and send. The ticket above follows the choice. The server
 * decides the kind and the amount; this only sends the choice, the proof and the note.
 */

export type SendOutcome =
  | { readonly ok: true; readonly requestId: string }
  | {
      readonly ok: false;
      readonly reason: "invalid" | "no-proof" | "not-offered" | "already-waiting";
    }
  | { readonly ok: false; readonly reason: "slow-down"; readonly retryAfterSeconds: number };

export type SendAction = (input: {
  readonly choice: PaidChoice | "upgrade";
  readonly proofId: string;
  readonly note: string;
}) => Promise<ActionResult<SendOutcome>>;

const REFUSALS = {
  invalid: "Check the form and send it again.",
  "no-proof": "Attach the picture or PDF of your payment again.",
  "not-offered": "This is not open to you now. Go back to the Tiers to see what is.",
  "already-waiting": "You already have a request waiting. Cancel it first to send a new one.",
} as const;

export type FormProps = {
  readonly upgrade: UpgradeShown | null;
  readonly choices: readonly TierChoice[];
  readonly chosen: PaidChoice | null;
  readonly rejected: string | null;
  readonly send: SendAction;
  /** How to pay: before the form, so a Student on a phone pays first (decision 241). */
  readonly pay?: ReactNode;
  /** What follows the form: beside it from the two-column width. */
  readonly children?: ReactNode;
};

type Problems = { readonly file?: string; readonly form?: string };

function outcomeProblem(result: ActionResult<SendOutcome>): string | null {
  if (!result.ok) return result.error.message;
  if (result.data.ok) return null;
  if (result.data.reason === "slow-down") return slowDownWords(result.data.retryAfterSeconds);
  return REFUSALS[result.data.reason];
}

type Entry = {
  readonly file: File | null;
  readonly note: string;
  readonly choice: PaidChoice | null;
};

/** Checks and sends the proof, then the request; answers what to put right, or nothing. */
async function sendAll(props: FormProps, entry: Entry): Promise<Problems> {
  const fileProblem = proofProblem(entry.file);
  if (fileProblem !== null || entry.file === null) return { file: fileProblem ?? "" };
  const proof = await sendProof(entry.file);
  if (!proof.ok) return { file: proof.problem };
  const choice = props.upgrade === null ? (entry.choice ?? "1") : "upgrade";
  const result = await props
    .send({ choice, proofId: proof.proofId, note: entry.note })
    .catch(() => null);
  const problem = result === null ? REFUSALS.invalid : outcomeProblem(result);
  return problem === null ? {} : { form: problem };
}

type FormState = { readonly entry: Entry; readonly busy: boolean; readonly problems: Problems };

function useRequestForm(props: FormProps) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>({
    entry: { file: null, note: "", choice: props.chosen },
    busy: false,
    problems: {},
  });
  const change = (patch: Partial<Entry>): void => {
    setForm((was) => ({ ...was, entry: { ...was.entry, ...patch } }));
  };
  const onSubmit = (event: SyntheticEvent): void => {
    event.preventDefault();
    setForm((was) => ({ ...was, busy: true, problems: {} }));
    void sendAll(props, form.entry).then((problems) => {
      setForm((was) => ({ ...was, busy: false, problems }));
      if (Object.keys(problems).length === 0) router.refresh();
    });
  };
  return { form, change, onSubmit };
}

type TicketFace = {
  readonly rank: 1 | 2;
  readonly eyebrow: string;
  readonly name: string;
  readonly amount: string;
};

function ticketOf(props: FormProps, choice: PaidChoice | null): TicketFace {
  const { upgrade } = props;
  if (upgrade !== null)
    return {
      rank: 2,
      eyebrow: `Upgrade from ${upgrade.fromName}`,
      name: upgrade.name,
      amount: upgrade.extra,
    };
  const item = props.choices.find((entry) => entry.choice === choice) ?? props.choices[0];
  return {
    rank: item?.rank ?? 1,
    eyebrow: "Premium Request",
    name: item?.name ?? "",
    amount: item?.price ?? "",
  };
}

function Fields({
  props,
  form,
  change,
}: Readonly<{
  props: FormProps;
  form: FormState;
  change: (patch: Partial<Entry>) => void;
}>): ReactNode {
  return (
    <>
      {props.upgrade === null ? (
        <Choices
          choices={props.choices}
          chosen={form.entry.choice}
          choose={(choice) => {
            change({ choice });
          }}
        />
      ) : (
        <UpgradeBox upgrade={props.upgrade} />
      )}
      <ProofField
        problem={form.problems.file}
        pick={(file) => {
          change({ file });
        }}
      />
      <TextArea
        {...{ id: "request-note", label: "Note", aside: "(optional)", rows: 2 }}
        maxLength={REQUEST_NOTE_MAX}
        placeholder="Anything the Admin should know"
        value={form.entry.note}
        onChange={(event) => {
          change({ note: event.currentTarget.value });
        }}
      />
    </>
  );
}

function Send({ upgrade, form }: Readonly<{ upgrade: boolean; form: FormState }>): ReactNode {
  const label = upgrade ? "Send the upgrade request" : "Send the request";
  return (
    <>
      {form.problems.form === undefined ? null : (
        <p className={styles["err"]} role="alert">
          {form.problems.form}
        </p>
      )}
      <Button type="submit" variant="module" wide disabled={form.busy}>
        {form.busy ? "Sending…" : label}
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Button>
    </>
  );
}

export function RequestForm(props: Readonly<FormProps>): ReactNode {
  const { form, change, onSubmit } = useRequestForm(props);
  const upgrade = props.upgrade !== null;
  return (
    <div className={styles["grid"]} data-pay-first={props.pay === undefined ? undefined : "true"}>
      <Ticket
        {...ticketOf(props, form.entry.choice)}
        stamp={{ big: "New", small: "not sent yet" }}
      />
      {props.pay === undefined ? null : <div className={styles["pay"]}>{props.pay}</div>}
      <form
        className={`${styles["card"] ?? ""} ${styles["form"] ?? ""}`}
        onSubmit={onSubmit}
        noValidate
        data-m={upgrade || form.entry.choice === "2" ? "gold" : "brand"}
      >
        <h2>{upgrade ? "Send proof of the extra payment" : "Send your proof of payment"}</h2>
        {props.rejected === null ? null : <Rejected reason={props.rejected} />}
        <Fields props={props} form={form} change={change} />
        <Send upgrade={upgrade} form={form} />
      </form>
      {props.children === undefined ? null : (
        <div className={styles["after"]}>{props.children}</div>
      )}
    </div>
  );
}
