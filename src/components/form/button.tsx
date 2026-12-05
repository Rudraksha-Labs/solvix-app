import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import styles from "./button.module.css";

export type ButtonVariant = "primary" | "ghost" | "link" | "ink" | "danger" | "module";

type ButtonProps = ComponentProps<"button"> & {
  readonly variant?: ButtonVariant;
  /** Full width: the main button of a form on a phone. */
  readonly wide?: boolean;
  /** Small: 44 px high, for rows, menus and the admin side. */
  readonly small?: boolean;
};

/**
 * The button (design system 10.3): a chunky piece with a solid lower edge that sinks when
 * pressed. Primary is Solvix violet, ghost the safe choice, link an inline action, ink the admin
 * side's main action, danger a destructive one, and module the colours of the Module or Tier
 * around it (`data-m`).
 */
export function Button({
  variant = "primary",
  wide = false,
  small = false,
  className,
  type = "button",
  ...props
}: Readonly<ButtonProps>): ReactNode {
  const classes = [styles["btn"], className].filter(Boolean).join(" ");
  return (
    <button
      {...props}
      type={type}
      className={classes}
      data-variant={variant}
      data-wide={wide ? "true" : undefined}
      data-small={small ? "true" : undefined}
    />
  );
}

/** A link that looks like a button, for a way somewhere ("Back to Home"). */
export function ButtonLink({
  variant = "primary",
  small = false,
  className,
  ...props
}: Readonly<
  ComponentProps<typeof Link> & { readonly variant?: ButtonVariant; readonly small?: boolean }
>): ReactNode {
  const classes = [styles["btn"], className].filter(Boolean).join(" ");
  return (
    <Link
      {...props}
      className={classes}
      data-variant={variant}
      data-small={small ? "true" : undefined}
    />
  );
}
