import type { ComponentProps, ReactNode } from "react";

import styles from "./field.module.css";

export type FieldProps = Omit<ComponentProps<"input">, "id"> & {
  readonly id: string;
  readonly label: string;
  /** What to do to put it right; shown under the field and read with it. */
  readonly error?: string | undefined;
};

/** The id of a field's error message, which the field points at with aria-describedby. */
export function errorId(id: string): string {
  return `${id}-error`;
}

/** A field's message under it: says what to do, in the error colour with its words (DS-4). */
export function FieldError({
  id,
  error,
}: Readonly<{ id: string; error?: string | undefined }>): ReactNode {
  if (error === undefined || error === "") return null;
  return (
    <span id={errorId(id)} className={styles["err"]}>
      {error}
    </span>
  );
}

/** A text field with its label above and its error below (design system 10.4). */
export function TextField({
  id,
  label,
  error,
  className,
  ...input
}: Readonly<FieldProps>): ReactNode {
  const invalid = error !== undefined && error !== "";
  return (
    <div className={styles["field"]}>
      <label htmlFor={id}>{label}</label>
      <input
        {...input}
        id={id}
        className={[styles["inp"], className].filter(Boolean).join(" ")}
        aria-invalid={invalid ? "true" : undefined}
        aria-describedby={invalid ? errorId(id) : input["aria-describedby"]}
      />
      <FieldError id={id} error={error} />
    </div>
  );
}
