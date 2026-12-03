import type { ReactNode } from "react";

import { TextArea } from "@/components/form/text-area";
import { TextField } from "@/components/form/text-field";
import { NOTE_MAX } from "@/lib/forms/consultancies";

import styles from "./consultancies.module.css";

export type Errors = Readonly<Record<string, string>>;

export type DetailsValues = {
  readonly name: string;
  readonly contactPerson: string;
  readonly phone: string;
  readonly email: string;
};

/**
 * A Consultancy's details (story 193): its name, contact person, phone and email, in the add
 * dialog and on its page. Each field is marked with what to do when it is wrong.
 */
export function DetailsFields({
  idPrefix,
  errors,
  values,
  onName,
}: Readonly<{
  idPrefix: string;
  errors: Errors;
  values?: DetailsValues;
  onName?: (name: string) => void;
}>): ReactNode {
  return (
    <>
      <TextField
        id={`${idPrefix}-name`}
        name="name"
        label="Name"
        autoComplete="off"
        defaultValue={values?.name}
        onChange={(event) => onName?.(event.currentTarget.value)}
        error={errors["name"]}
      />
      <ContactFields idPrefix={idPrefix} errors={errors} values={values} />
    </>
  );
}

function ContactFields({
  idPrefix,
  errors,
  values,
}: Readonly<{ idPrefix: string; errors: Errors; values: DetailsValues | undefined }>): ReactNode {
  return (
    <>
      <div className={styles["two"]}>
        <TextField
          id={`${idPrefix}-contact`}
          name="contactPerson"
          label="Contact person"
          autoComplete="off"
          defaultValue={values?.contactPerson}
          error={errors["contactPerson"]}
        />
        <TextField
          id={`${idPrefix}-phone`}
          name="phone"
          label="Phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          defaultValue={values?.phone}
          error={errors["phone"]}
        />
      </div>
      <TextField
        id={`${idPrefix}-email`}
        name="email"
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="off"
        defaultValue={values?.email}
        error={errors["email"]}
      />
    </>
  );
}

/** The note about a Consultancy: only Admins see it. */
export function NoteField({
  id,
  error,
  value,
}: Readonly<{ id: string; error: string | undefined; value?: string }>): ReactNode {
  return (
    <TextArea
      id={id}
      name="note"
      label="Note"
      aside="(optional, only Admins see it)"
      rows={3}
      maxLength={NOTE_MAX}
      defaultValue={value}
      error={error}
    />
  );
}

/** Why the last change was refused, kept in place above the buttons (10.7's error box). */
export function Refusal({ text }: Readonly<{ text: string | null }>): ReactNode {
  if (text === null) return null;
  return (
    <p className={styles["refusal"]} role="alert">
      {text}
    </p>
  );
}
