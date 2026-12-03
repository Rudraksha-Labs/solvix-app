"use client";

import { useState, type ReactNode, type SubmitEvent } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import { TierBadge } from "@/components/ui/tier-badge";
import { entriesToObject } from "@/lib/entry";
import { fieldMessages } from "@/lib/forms/accounts";
import { REASON_MAX, rejectLinkForm } from "@/lib/forms/consultancies";
import { dateWords } from "@/lib/time";

import table from "../../consultancies/_parts/consultancies.module.css";
import { Refusal } from "../../consultancies/_parts/details-fields";
import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import { approveLinkAction, rejectLinkAction } from "../actions";
import styles from "./links.module.css";
import {
  approveButton,
  approveLead,
  approvedSaid,
  refusalWords,
  rejectedSaid,
  type Said,
  type WaitingRow,
} from "./words";

/**
 * Approving and rejecting a Consultancy Link (stories 200 and 201; prototype: Admin, Consultancy
 * links). Approving says what it does (links the Student and starts the Trial, with its end, or
 * why no Trial starts); rejecting asks for a reason the Student reads, checked here first.
 */

type Props = {
  readonly row: WaitingRow;
  /** The free Tier's name, from Settings (DS-9). */
  readonly freeTier: string;
  readonly onClose: () => void;
};

/** What the reject action answered, as the page receives it. */
type RejectAnswer =
  | { readonly ok: true; readonly consultancy: string }
  | { readonly ok: false; readonly reason: string }
  | { readonly problem: "not-found" };

function closeOn(onClose: () => void) {
  return (open: boolean): void => {
    if (!open) onClose();
  };
}

function closeWhen(onClose: () => void) {
  return (_result: unknown, ok: boolean): void => {
    if (ok) onClose();
  };
}

function Facts({ row }: Readonly<{ row: WaitingRow }>): ReactNode {
  const { offer } = row;
  return (
    <dl className={styles["facts"]}>
      <dt>Student</dt>
      <dd>
        {row.name}
        <span className={table["sub"]}>{row.email}</span>
      </dd>
      <dt>Consultancy</dt>
      <dd>{row.consultancy}</dd>
      <dt>Partner Code</dt>
      <dd>
        <span className={table["code"]}>{row.partnerCode}</span>
      </dd>
      {offer.kind === "trial" ? (
        <>
          <dt>Trial</dt>
          <dd className={styles["trial"]}>
            <TierBadge tier={{ name: offer.tierName, rank: offer.tierRank, trial: true }} />
            for {offer.days === 1 ? "1 day" : `${String(offer.days)} days`}, starting today
          </dd>
          <dt>The Trial ends</dt>
          <dd>
            <b>{dateWords(offer.endsAt)}</b>
          </dd>
        </>
      ) : null}
    </dl>
  );
}

function DialogFooter({
  pending,
  onClose,
  children,
}: Readonly<{ pending: boolean; onClose: () => void; children: ReactNode }>): ReactNode {
  return (
    <>
      <Button variant="ghost" small onClick={onClose} disabled={pending}>
        Cancel
      </Button>
      {children}
    </>
  );
}

export function ApproveDialog({ row, freeTier, onClose }: Readonly<Props>): ReactNode {
  const action = useAdminAction(
    approveLinkAction,
    (r) => approvedSaid(row.name, r),
    closeWhen(onClose),
  );
  const approve = (): void => {
    const data = new FormData();
    data.set("linkId", row.linkId);
    action.send(data);
  };
  const footer = (
    <DialogFooter pending={action.pending} onClose={onClose}>
      <Button variant="ink" small disabled={action.pending} onClick={approve}>
        {action.pending ? "Approving…" : approveButton(row.offer)}
      </Button>
    </DialogFooter>
  );
  return (
    <Dialog
      open
      onOpenChange={closeOn(onClose)}
      title={`Approve ${row.name}'s Consultancy link?`}
      footer={footer}
    >
      <p>{approveLead(row.offer)}</p>
      <Facts row={row} />
      {row.offer.kind === "trial" ? (
        <p className={table["hint"]}>
          After that the Student is on {freeTier} unless they send a Premium Request. A Student gets
          the Trial once.
        </p>
      ) : null}
      <Refusal text={action.refusal} />
    </Dialog>
  );
}

const REJECT_FORM = "reject-link";

function ReasonHint(): ReactNode {
  return (
    <span id="lk-reason-hint" className={table["hint"]}>
      The Student reads this in their Settings. Say what to do next, such as “The Consultancy did
      not recognise you. Ask them to confirm, then enter the code again.”
    </span>
  );
}

function rejectSaid(name: string) {
  return (r: RejectAnswer): Said => {
    if ("problem" in r) return refusalWords("not-found");
    return r.ok ? rejectedSaid(name) : refusalWords(r.reason);
  };
}

/** The reason, checked here first with the server's own schema; nothing is sent while wrong. */
function useReason(send: (data: FormData) => void) {
  const [error, setError] = useState<string | undefined>(undefined);
  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const problem = fieldMessages(rejectLinkForm.schema, entriesToObject(data.entries()))["reason"];
    setError(problem);
    if (problem === undefined) send(data);
  };
  return { error, submit };
}

export function RejectDialog({ row, onClose }: Readonly<Props>): ReactNode {
  const action = useAdminAction(rejectLinkAction, rejectSaid(row.name), closeWhen(onClose));
  const reason = useReason(action.send);
  const footer = (
    <DialogFooter pending={action.pending} onClose={onClose}>
      <Button variant="danger" small type="submit" form={REJECT_FORM} disabled={action.pending}>
        {action.pending ? "Rejecting…" : "Reject the link"}
      </Button>
    </DialogFooter>
  );
  return (
    <Dialog
      open
      onOpenChange={closeOn(onClose)}
      title={`Reject ${row.name}'s Consultancy link?`}
      footer={footer}
    >
      <p>
        {row.name} is not linked to {row.consultancy} and gets no Trial. They stay on their Tier and
        can enter a Partner Code again.
      </p>
      <form id={REJECT_FORM} className={table["form"]} noValidate onSubmit={reason.submit}>
        <input type="hidden" name="linkId" value={row.linkId} />
        <TextArea
          id="lk-reason"
          name="reason"
          label="Reason"
          rows={3}
          maxLength={REASON_MAX}
          error={reason.error}
          aria-describedby="lk-reason-hint"
        />
        <ReasonHint />
        <Refusal text={action.refusal} />
      </form>
    </Dialog>
  );
}
