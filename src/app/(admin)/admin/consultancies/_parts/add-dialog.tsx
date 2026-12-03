"use client";

import { Plus } from "lucide-react";
import { useState, type ReactNode, type SubmitEvent } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TextField } from "@/components/form/text-field";
import { entriesToObject } from "@/lib/entry";
import { fieldMessages } from "@/lib/forms/accounts";
import { addConsultancyForm, suggestPartnerCode } from "@/lib/forms/consultancies";

import { addConsultancyAction } from "../actions";
import styles from "./consultancies.module.css";
import { DetailsFields, NoteField, Refusal, type Errors } from "./details-fields";
import { useAdminAction } from "./use-admin-action";
import { resultWords } from "./words";

const FORM_ID = "add-consultancy";

/** "Add a Consultancy" (story 193; prototype: Consultancies): the page's main action. */
export function AddConsultancyButton(): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ink"
        small
        onClick={() => {
          setOpen(true);
        }}
      >
        <Plus aria-hidden="true" strokeWidth={2.2} />
        Add a Consultancy
      </Button>
      {open ? (
        <AddDialog
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * The form's values checked here first; wrong ones are marked and nothing is sent. Sent without
 * the form's own action, so a refused try keeps what the Admin typed.
 */
function checked(event: SubmitEvent<HTMLFormElement>, send: (data: FormData) => void): Errors {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const errors = fieldMessages(addConsultancyForm.schema, entriesToObject(data.entries()));
  if (Object.keys(errors).length === 0) send(data);
  return errors;
}

/** The code suggested from the name, until the Admin types their own (story 194). */
function useSuggestedCode(): {
  readonly code: string;
  readonly own: boolean;
  readonly nameTyped: (name: string) => void;
  readonly codeTyped: (code: string) => void;
  readonly suggest: () => void;
} {
  const [state, setState] = useState({ name: "", code: "", own: false });
  const year = new Date().getFullYear();
  return {
    code: state.code,
    own: state.own,
    nameTyped: (name) => {
      setState((was) => ({
        ...was,
        name,
        code: was.own ? was.code : suggestPartnerCode(name, year),
      }));
    },
    codeTyped: (code) => {
      setState((was) => ({ ...was, code, own: true }));
    },
    suggest: () => {
      setState((was) => ({ ...was, own: false, code: suggestPartnerCode(was.name, year) }));
    },
  };
}

function codeHint(own: boolean, code: string): string {
  const first = own
    ? "Your own code."
    : code === ""
      ? "A code is suggested when you type the name."
      : "Suggested from the name. Type over it to choose your own.";
  return `${first} Once a Student has used a code it cannot be changed.`;
}

function AddDialog({ onClose }: Readonly<{ onClose: () => void }>): ReactNode {
  const action = useAdminAction(
    addConsultancyAction,
    (r) => resultWords("add", r),
    (_r, ok) => {
      if (ok) onClose();
    },
  );
  const [errors, setErrors] = useState<Errors>({});
  const code = useSuggestedCode();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Add a Consultancy"
      footer={<AddFooter pending={action.pending} onClose={onClose} />}
    >
      <form
        id={FORM_ID}
        className={styles["form"]}
        noValidate
        onSubmit={(event) => {
          setErrors(checked(event, action.send));
        }}
      >
        <DetailsFields idPrefix="ca" errors={errors} onName={code.nameTyped} />
        <CodeField code={code} error={errors["partnerCode"]} />
        <NoteField id="ca-note" error={errors["note"]} />
        <Refusal text={action.refusal} />
      </form>
    </Dialog>
  );
}

function CodeField({
  code,
  error,
}: Readonly<{ code: ReturnType<typeof useSuggestedCode>; error: string | undefined }>): ReactNode {
  return (
    <>
      <div className={styles["codeField"]}>
        <TextField
          id="ca-code"
          name="partnerCode"
          label="Partner Code"
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          className={styles["codeInput"]}
          value={code.code}
          onChange={(event) => {
            code.codeTyped(event.currentTarget.value);
          }}
          error={error}
          aria-describedby="ca-code-hint"
        />
        <Button variant="ghost" small onClick={code.suggest}>
          Suggest
        </Button>
      </div>
      <span id="ca-code-hint" className={styles["hint"]}>
        {codeHint(code.own, code.code)}
      </span>
    </>
  );
}

function AddFooter({
  pending,
  onClose,
}: Readonly<{ pending: boolean; onClose: () => void }>): ReactNode {
  return (
    <>
      <Button variant="ghost" small onClick={onClose}>
        Cancel
      </Button>
      <Button variant="ink" small type="submit" form={FORM_ID} disabled={pending}>
        {pending ? "Adding…" : "Add the Consultancy"}
      </Button>
    </>
  );
}
