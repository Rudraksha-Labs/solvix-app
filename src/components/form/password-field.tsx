"use client";

import { useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";

import { passwordRule } from "@/lib/forms/accounts";

import styles from "./field.module.css";
import { errorId, FieldError } from "./text-field";

type PasswordFieldProps = Omit<ComponentProps<"input">, "id" | "type"> & {
  readonly id: string;
  readonly label: string;
  readonly error?: string | undefined;
  /** Show the rule for a new password under the field, as it is typed (story 7). */
  readonly showRule?: boolean;
};

const TENTHS = 10;

function PasswordRule({ id, length }: Readonly<{ id: string; length: number }>): ReactNode {
  const rule = passwordRule(length);
  return (
    <div
      id={id}
      className={styles["rule"]}
      data-met={rule.met ? "true" : "false"}
      aria-live="polite"
    >
      <span>{rule.text}</span>
      <span
        className={styles["bar"]}
        data-filled={Math.round(rule.filled / TENTHS)}
        aria-hidden="true"
      >
        <i />
      </span>
    </div>
  );
}

/** "Show" and "Hide", inside the field's right end; the field keeps the focus. */
function ShowButton({
  id,
  shown,
  onToggle,
  field,
}: Readonly<{
  id: string;
  shown: boolean;
  onToggle: (shown: boolean) => void;
  field: RefObject<HTMLInputElement | null>;
}>): ReactNode {
  return (
    <button
      type="button"
      aria-pressed={shown}
      aria-controls={id}
      onClick={() => {
        onToggle(!shown);
        field.current?.focus();
      }}
    >
      {shown ? "Hide" : "Show"}
    </button>
  );
}

function hasError(error: string | undefined): boolean {
  return error !== undefined && error !== "";
}

function describedBy(id: string, invalid: boolean, showRule: boolean): string | undefined {
  const ids = [invalid ? errorId(id) : "", showRule ? `${id}-rule` : ""].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/**
 * A password field with "Show" and "Hide" inside its right end, and for a new password the rule
 * shown as it is typed (design system 10.4).
 */
export function PasswordField({
  id,
  label,
  error,
  showRule = false,
  onInput,
  ...input
}: Readonly<PasswordFieldProps>): ReactNode {
  const [shown, setShown] = useState(false);
  const [length, setLength] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className={styles["field"]}>
      <label htmlFor={id}>{label}</label>
      <div className={styles["pw"]}>
        <input
          {...input}
          ref={field}
          id={id}
          type={shown ? "text" : "password"}
          className={styles["inp"]}
          aria-invalid={hasError(error) ? "true" : undefined}
          aria-describedby={describedBy(id, hasError(error), showRule)}
          onInput={(event) => {
            setLength(event.currentTarget.value.length);
            onInput?.(event);
          }}
        />
        <ShowButton id={id} shown={shown} onToggle={setShown} field={field} />
      </div>
      {showRule ? <PasswordRule id={`${id}-rule`} length={length} /> : null}
      <FieldError id={id} error={error} />
    </div>
  );
}
