import type { ComponentProps, ReactNode } from "react";

import styles from "./button.module.css";

export type ButtonVariant = "primary" | "ghost" | "link";

type ButtonProps = ComponentProps<"button"> & {
  readonly variant?: ButtonVariant;
  /** Full width: the main button of a form on a phone. */
  readonly wide?: boolean;
};

/**
 * The button (design system 10.3): a chunky piece with a solid lower edge that sinks when
 * pressed. Primary is Solvix violet, ghost the safe choice, link an inline action.
 */
export function Button({
  variant = "primary",
  wide = false,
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
    />
  );
}
