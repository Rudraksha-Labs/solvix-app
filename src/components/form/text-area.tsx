import type { ComponentProps, ReactNode } from "react";

import styles from "./field.module.css";
import { errorId, FieldError } from "./text-field";

type TextAreaProps = Omit<ComponentProps<"textarea">, "id"> & {
  readonly id: string;
  readonly label: string;
  /** Said beside the label in a softer tone, such as "(optional)". */
  readonly aside?: string;
  readonly error?: string | undefined;
};

/** A text area with its label above and its error below (design system 10.4, Textarea). */
export function TextArea({
  id,
  label,
  aside,
  error,
  className,
  ...area
}: Readonly<TextAreaProps>): ReactNode {
  const invalid = error !== undefined && error !== "";
  return (
    <div className={styles["field"]}>
      <label htmlFor={id}>
        {label}
        {aside === undefined ? null : <span className={styles["aside"]}> {aside}</span>}
      </label>
      <textarea
        {...area}
        id={id}
        className={[styles["inp"], styles["area"], className].filter(Boolean).join(" ")}
        aria-invalid={invalid ? "true" : undefined}
        aria-describedby={invalid ? errorId(id) : area["aria-describedby"]}
      />
      <FieldError id={id} error={error} />
    </div>
  );
}
