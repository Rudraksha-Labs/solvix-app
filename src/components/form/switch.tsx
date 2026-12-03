import type { ReactNode } from "react";

import styles from "./switch.module.css";

/**
 * The on and off switch (design system 10.4, the admin side's `.ax-switch`): a native checkbox
 * with the switch role, so the keyboard, the form and assistive technology all know its state;
 * the word beside it says the state, so colour is never the only sign (DS-4).
 */
export function Switch({
  label,
  checked,
  onChange,
  onText = "On",
  offText = "Off",
}: Readonly<{
  /** What it switches, said in full to assistive technology. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  onText?: string;
  offText?: string;
}>): ReactNode {
  return (
    <label className={styles["switch"]}>
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        onChange={(event) => {
          onChange(event.currentTarget.checked);
        }}
      />
      <i aria-hidden="true" />
      <span aria-hidden="true">{checked ? onText : offText}</span>
    </label>
  );
}
