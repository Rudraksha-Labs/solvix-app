"use client";

import { ArrowDown, ArrowUp, Copy, Trash2, X, type LucideIcon } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";

import styles from "./form.module.css";

/**
 * The small pieces the form is made of: a labelled icon button (44 px, DS-6), the tools of a
 * row (move up, move down, copy, remove), and a field whose label sits above it.
 */

const ICONS = { up: ArrowUp, down: ArrowDown, copy: Copy, remove: Trash2, cross: X } as const;

export type IconName = keyof typeof ICONS;

export function IconButton({
  icon,
  label,
  onClick,
  disabled = false,
  danger = false,
}: Readonly<{
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}>): ReactNode {
  const Icon: LucideIcon = ICONS[icon];
  return (
    <button
      type="button"
      className={styles["iconBtn"]}
      aria-label={label}
      title={label}
      disabled={disabled}
      data-danger={danger ? "true" : undefined}
      onClick={onClick}
    >
      <Icon aria-hidden="true" strokeWidth={2.4} />
    </button>
  );
}

export type RowTools = {
  /** What the row is called in the buttons' labels, such as "question 7" or "paragraph B". */
  readonly name: string;
  readonly index: number;
  readonly count: number;
  readonly move?: ((by: -1 | 1) => void) | undefined;
  readonly copy?: (() => void) | undefined;
  readonly remove?: (() => void) | undefined;
  /** Whether the row may be removed now (some lists keep a smallest number). */
  readonly removable?: boolean;
};

function MoveButtons({
  name,
  index,
  count,
  move,
}: Readonly<RowTools & { move: (by: -1 | 1) => void }>): ReactNode {
  return (
    <>
      <IconButton
        icon="up"
        label={`Move ${name} up`}
        disabled={index === 0}
        onClick={() => {
          move(-1);
        }}
      />
      <IconButton
        icon="down"
        label={`Move ${name} down`}
        disabled={index === count - 1}
        onClick={() => {
          move(1);
        }}
      />
    </>
  );
}

/** Move up, move down, copy and remove, each saying what it does to which row. */
export function Tools(props: Readonly<RowTools>): ReactNode {
  const { name, move, copy, remove, removable = true } = props;
  return (
    <span className={styles["tools"]}>
      {move === undefined ? null : <MoveButtons {...props} move={move} />}
      {copy === undefined ? null : <IconButton icon="copy" label={`Copy ${name}`} onClick={copy} />}
      {remove === undefined ? null : (
        <IconButton
          icon="remove"
          label={`Remove ${name}`}
          danger
          disabled={!removable}
          onClick={remove}
        />
      )}
    </span>
  );
}

type FieldShape = {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly children: (id: string, hintId: string | undefined) => ReactNode;
};

/** A label above its control, and a hint under it read with it. */
export function Field({ label, hint, children }: Readonly<FieldShape>): ReactNode {
  const id = useId();
  const hintId = hint === undefined ? undefined : `${id}-hint`;
  return (
    <div className={styles["fields"]}>
      <label className={styles["label"]} htmlFor={id}>
        {label}
      </label>
      {children(id, hintId)}
      {hint === undefined ? null : (
        <span id={hintId} className={styles["hint"]}>
          {hint}
        </span>
      )}
    </div>
  );
}

type TextProps = Omit<ComponentProps<"input">, "onChange" | "value"> & {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly value: string;
  readonly onText: (text: string) => void;
};

export function TextInput({
  label,
  hint,
  value,
  onText,
  ...input
}: Readonly<TextProps>): ReactNode {
  return (
    <Field label={label} hint={hint}>
      {(id, hintId) => (
        <input
          autoComplete="off"
          {...input}
          id={id}
          className={styles["input"]}
          aria-describedby={hintId}
          value={value}
          onChange={(event) => {
            onText(event.target.value);
          }}
        />
      )}
    </Field>
  );
}

type AreaProps = Omit<ComponentProps<"textarea">, "onChange" | "value"> & {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly value: string;
  readonly onText: (text: string) => void;
  readonly reading?: boolean;
};

export function TextBox({
  label,
  hint,
  value,
  onText,
  reading = false,
  rows = 2,
  ...area
}: Readonly<AreaProps>): ReactNode {
  return (
    <Field label={label} hint={hint}>
      {(id, hintId) => (
        <textarea
          {...area}
          id={id}
          rows={rows}
          className={[styles["input"], reading ? styles["read"] : ""].join(" ")}
          aria-describedby={hintId}
          value={value}
          onChange={(event) => {
            onText(event.target.value);
          }}
        />
      )}
    </Field>
  );
}

/** A whole number from a field, or null when it is empty or not one. */
export function wholeOrNull(text: string): number | null {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 && value <= 999 ? value : null;
}

type NumberProps = {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly value: number | null;
  readonly onNumber: (value: number | null) => void;
  readonly step?: number;
};

export function NumberInput({
  label,
  hint,
  value,
  onNumber,
  step = 1,
}: Readonly<NumberProps>): ReactNode {
  return (
    <TextInput
      label={label}
      hint={hint}
      type="number"
      inputMode={step === 1 ? "numeric" : "decimal"}
      min={0}
      step={step}
      value={value === null ? "" : String(value)}
      onText={(text) => {
        onNumber(step === 1 ? wholeOrNull(text) : decimalOrNull(text));
      }}
    />
  );
}

function decimalOrNull(text: string): number | null {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && value <= 99 ? value : null;
}

type SelectProps = {
  readonly label: string;
  readonly hint?: string | undefined;
  readonly value: string;
  /** Each choice as its value and its words; an empty value is "none chosen". */
  readonly choices: readonly (readonly [string, string])[];
  readonly onChoose: (value: string) => void;
};

/** A choice from a short list, its label above it. */
export function Select({
  label,
  hint,
  value,
  choices,
  onChoose,
}: Readonly<SelectProps>): ReactNode {
  return (
    <Field label={label} hint={hint}>
      {(id, hintId) => (
        <select
          id={id}
          className={styles["select"]}
          aria-describedby={hintId}
          value={value}
          onChange={(event) => {
            onChoose(event.target.value);
          }}
        >
          {choices.map(([choice, words]) => (
            <option key={choice} value={choice}>
              {words}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
