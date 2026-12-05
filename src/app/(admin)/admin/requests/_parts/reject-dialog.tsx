"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode, type SubmitEvent } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import { entriesToObject } from "@/lib/entry";
import { fieldMessages } from "@/lib/forms/accounts";
import { DECISION_REASON_MAX, rejectRequestForm } from "@/lib/forms/premium";

import table from "../../consultancies/_parts/consultancies.module.css";
import { Refusal } from "../../consultancies/_parts/details-fields";
import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import { rejectRequestAction } from "../actions";
import type { OpenRequest } from "./rows";
import { rejectedSaid } from "./words";

/**
 * Rejecting a request with a reason the Student reads (story 206; prototype: Admin, Premium
 * Requests, "Reject"): the reason is checked here first with the server's own schema, and nothing
 * is sent while it is wrong. The Student stays on their Tier and may send a new request.
 */

const FORM = "reject-request";

function useReject(request: OpenRequest, onClose: () => void) {
  const router = useRouter();
  const [error, setError] = useState<string | undefined>(undefined);
  const action = useAdminAction(
    rejectRequestAction,
    (answer) => rejectedSaid(request.name, answer),
    (_answer, ok) => {
      if (!ok) return;
      onClose();
      router.push("/admin/requests");
    },
  );
  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values = entriesToObject(data.entries());
    const problem = fieldMessages(rejectRequestForm.schema, values)["reason"];
    setError(problem);
    if (problem === undefined) action.send(data);
  };
  return { error, submit, pending: action.pending, refusal: action.refusal };
}

function Footer({
  pending,
  onClose,
}: Readonly<{ pending: boolean; onClose: () => void }>): ReactNode {
  return (
    <>
      <Button variant="ghost" small onClick={onClose} disabled={pending}>
        Cancel
      </Button>
      <Button variant="danger" small type="submit" form={FORM} disabled={pending}>
        {pending ? "Rejecting…" : "Reject the request"}
      </Button>
    </>
  );
}

export function RejectDialog({
  request,
  onClose,
}: Readonly<{ request: OpenRequest; onClose: () => void }>): ReactNode {
  const reject = useReject(request, onClose);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`Reject ${request.name}'s request`}
      footer={<Footer pending={reject.pending} onClose={onClose} />}
    >
      <p>The Student stays on their Tier and can send a new request.</p>
      <form id={FORM} className={table["form"]} noValidate onSubmit={reject.submit}>
        <input type="hidden" name="requestId" value={request.id} />
        <TextArea
          id="rj-reason"
          name="reason"
          label="Reason"
          rows={3}
          maxLength={DECISION_REASON_MAX}
          error={reject.error}
          aria-describedby="rj-reason-hint"
        />
        <span id="rj-reason-hint" className={table["hint"]}>
          The Student sees this. Say what to do next, such as “The screenshot shows a different
          amount.”
        </span>
        <Refusal text={reject.refusal} />
      </form>
    </Dialog>
  );
}
