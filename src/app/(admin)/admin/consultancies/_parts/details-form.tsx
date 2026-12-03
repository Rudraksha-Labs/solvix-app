"use client";

import { Lock } from "lucide-react";
import { useState, type ReactNode, type SubmitEvent } from "react";

import { Button } from "@/components/form/button";
import { TextField } from "@/components/form/text-field";
import { entriesToObject } from "@/lib/entry";
import { fieldMessages } from "@/lib/forms/accounts";
import { editConsultancyForm } from "@/lib/forms/consultancies";
import type { ConsultancyDetail } from "@/modules/consultancies";

import { editConsultancyAction } from "../actions";
import { CodeSwitch } from "./code-switch";
import styles from "./consultancies.module.css";
import { CopyCode } from "./copy-code";
import { DetailsFields, NoteField, Refusal, type Errors } from "./details-fields";
import { useAdminAction } from "./use-admin-action";
import { resultWords } from "./words";

/**
 * A Consultancy's page, its two cards (stories 194, 195 and 198; prototype: Consultancies, one
 * Consultancy): its details, saved together; and its Partner Code with a copy button and its
 * switch. The code can be changed only while no Student has used it, and the card says so.
 */

const FORM_ID = "consultancy-details";

/** Checked here first, then sent; a refused try keeps what the Admin typed. */
function checked(event: SubmitEvent<HTMLFormElement>, send: (data: FormData) => void): Errors {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const errors = fieldMessages(editConsultancyForm.schema, entriesToObject(data.entries()));
  if (Object.keys(errors).length === 0) send(data);
  return errors;
}

export function ConsultancyCards({ detail }: Readonly<{ detail: ConsultancyDetail }>): ReactNode {
  const action = useAdminAction(editConsultancyAction, (r) => resultWords("edit", r));
  const [errors, setErrors] = useState<Errors>({});
  return (
    <div className={styles["grid"]}>
      <section className={styles["card"]} aria-labelledby="cd-details">
        <h2 id="cd-details">Details</h2>
        <form
          id={FORM_ID}
          className={styles["form"]}
          noValidate
          onSubmit={(event) => {
            setErrors(checked(event, action.send));
          }}
        >
          <input type="hidden" name="consultancyId" value={detail.id} />
          <DetailsFields idPrefix="cd" errors={errors} values={detail} />
          <NoteField id="cd-note" error={errors["note"]} value={detail.note} />
          <Refusal text={action.refusal} />
          <Button variant="ink" small type="submit" disabled={action.pending}>
            {action.pending ? "Saving…" : "Save"}
          </Button>
        </form>
      </section>
      <CodeCard detail={detail} error={errors["partnerCode"]} />
    </div>
  );
}

function CodeCard({
  detail,
  error,
}: Readonly<{ detail: ConsultancyDetail; error: string | undefined }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="cd-code-title">
      <h2 id="cd-code-title">Partner Code</h2>
      <span className={styles["codeRow"]}>
        <span className={styles["bigCode"]}>{detail.partnerCode}</span>
        <CopyCode code={detail.partnerCode} />
      </span>
      {detail.codeUsed ? (
        <p className={styles["note"]}>
          <Lock aria-hidden="true" strokeWidth={2.2} />
          Students have used this code, so it cannot be changed. If the Consultancy needs a new one,
          switch this one off and add the Consultancy again with a new code.
        </p>
      ) : (
        <CodeEdit code={detail.partnerCode} error={error} />
      )}
      <div className={styles["switchRow"]}>
        <span className={styles["label"]}>The code is</span>
        <CodeSwitch
          id={detail.id}
          code={detail.partnerCode}
          active={detail.codeActive}
          onText="On: Students can use it"
          offText="Off: cannot be used"
        />
      </div>
      <p className={styles["hint"]}>
        Off stops new Students entering it; linked Students stay linked.
      </p>
    </section>
  );
}

function CodeEdit({ code, error }: Readonly<{ code: string; error: string | undefined }>) {
  return (
    <>
      <TextField
        id="cd-code"
        name="partnerCode"
        form={FORM_ID}
        label="Change the Partner Code"
        autoComplete="off"
        spellCheck={false}
        maxLength={12}
        defaultValue={code}
        className={styles["codeInput"]}
        error={error}
        aria-describedby="cd-code-hint"
      />
      <span id="cd-code-hint" className={styles["hint"]}>
        No Student has used it yet, so it can still be changed. Save the details to keep it.
      </span>
    </>
  );
}
