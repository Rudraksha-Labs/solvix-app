"use client";

import { CircleCheck, CircleSlash, Plus } from "lucide-react";
import type { ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TextArea } from "@/components/form/text-area";
import { TextField } from "@/components/form/text-field";
import { GRANT_REASON_MAX } from "@/lib/forms/allowance";
import { MOCK_KIND_WORDS, MOCK_KINDS } from "@/lib/forms/settings";
import { deactivateStudentForm, EXTRA_MOCKS_MAX, extraMocksForm } from "@/lib/forms/students";

import table from "../../consultancies/_parts/consultancies.module.css";
import { Refusal } from "../../consultancies/_parts/details-fields";
import { useAdminAction } from "../../consultancies/_parts/use-admin-action";
import requests from "../../requests/_parts/requests.module.css";
import {
  deactivateStudentAction,
  extraMocksAction,
  reactivateStudentAction,
} from "../[id]/actions";
import { closeWhen, Footer, openChange, useChecked } from "./premium-dialogs";
import { Opener, ReasonDialog, type Student } from "./reason-dialog";
import { activeSaid, extraSaid } from "./student-words";

/**
 * Giving a Student extra mocks for this month (story 188), and deactivating their account after
 * a confirmation with a reason, or reactivating it (story 189; prototype: One Student). A
 * deactivated Student cannot log in; nothing is deleted.
 */

function ExtraFields({
  errors,
}: Readonly<{ errors: Readonly<Record<string, string | undefined>> }>): ReactNode {
  return (
    <div className={table["two"]}>
      <div className={requests["field"]}>
        <label htmlFor="ex-kind">Kind of mock</label>
        <select id="ex-kind" name="kind" className={requests["select"]} defaultValue="module">
          {MOCK_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {MOCK_KIND_WORDS[kind]}
            </option>
          ))}
        </select>
      </div>
      <TextField
        id="ex-n"
        name="amount"
        type="number"
        label="How many"
        inputMode="numeric"
        min={1}
        max={EXTRA_MOCKS_MAX}
        defaultValue="1"
        error={errors["amount"]}
      />
    </div>
  );
}

function ExtraDialog({ student, onClose }: Readonly<{ student: Student; onClose: () => void }>) {
  const action = useAdminAction(
    extraMocksAction,
    (answer) => extraSaid(student.name, answer),
    closeWhen(onClose),
  );
  const checked = useChecked(extraMocksForm.schema, action.send);
  const label = action.pending ? "Giving…" : "Give extra mocks";
  return (
    <Dialog
      open
      onOpenChange={openChange(onClose)}
      title={`Give ${student.name} extra mocks`}
      footer={<Footer form="extra" label={label} pending={action.pending} onClose={onClose} />}
    >
      <p>Added to this month&apos;s Monthly Allowance only.</p>
      <form id="extra" className={table["form"]} noValidate onSubmit={checked.submit}>
        <input type="hidden" name="studentId" value={student.id} />
        <ExtraFields errors={checked.errors} />
        <TextArea
          id="ex-reason"
          name="reason"
          label="Reason"
          rows={2}
          maxLength={GRANT_REASON_MAX}
          error={checked.errors["reason"]}
          aria-describedby="ex-hint"
        />
        <span id="ex-hint" className={table["hint"]}>
          Such as “A Listening recording could not be played.”
        </span>
        <Refusal text={action.refusal} />
      </form>
    </Dialog>
  );
}

/** "Give extra mocks" (story 188): for this month only, with a reason. */
export function ExtraMocksButton({ student }: Readonly<{ student: Student }>): ReactNode {
  return (
    <Opener
      variant="ghost"
      icon={<Plus aria-hidden="true" strokeWidth={2.4} />}
      label="Give extra mocks"
      dialog={(close) => <ExtraDialog student={student} onClose={close} />}
    />
  );
}

function Reactivate({ student }: Readonly<{ student: Student }>): ReactNode {
  const action = useAdminAction(reactivateStudentAction, (answer) => activeSaid(true, answer));
  return (
    <Button
      variant="ink"
      small
      disabled={action.pending}
      onClick={() => {
        const data = new FormData();
        data.set("studentId", student.id);
        action.send(data);
      }}
    >
      <CircleCheck aria-hidden="true" strokeWidth={2.4} />
      {action.pending ? "Reactivating…" : "Reactivate account"}
    </Button>
  );
}

type AccountProps = {
  readonly student: Student;
  readonly active: boolean;
  readonly paying: boolean;
};

export function AccountButton({ student, active, paying }: AccountProps): ReactNode {
  if (!active) return <Reactivate student={student} />;
  const keeps = paying ? ", and their Premium Period keeps running" : "";
  return (
    <Opener
      variant="danger"
      icon={<CircleSlash aria-hidden="true" strokeWidth={2.4} />}
      label="Deactivate account"
      dialog={(close) => (
        <ReasonDialog
          id="deactivate"
          title={`Deactivate ${student.name}'s account?`}
          body={
            <p>
              {student.name} is logged out at once and cannot log in{keeps}. Nothing is deleted.
            </p>
          }
          label="Deactivate account"
          danger
          student={student}
          schema={deactivateStudentForm.schema}
          action={deactivateStudentAction}
          wordsOf={(answer) => activeSaid(false, answer)}
          onClose={close}
        />
      )}
    />
  );
}
