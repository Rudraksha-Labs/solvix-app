"use client";

import { X } from "lucide-react";
import { Dialog as Radix } from "radix-ui";
import type { ReactNode } from "react";

import styles from "./dialog.module.css";

type DialogProps = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  /** One line under the title; read with the dialog. */
  readonly description?: string;
  /** A bottom sheet on a phone, a dialog from 700 px (10.7). */
  readonly sheet?: boolean;
  readonly children: ReactNode;
  /** The buttons, safe choice first, in one row at the end. */
  readonly footer?: ReactNode;
  /** The Student side's dialog (`.dlg`): rounder, roomier, two equal buttons (10.7). */
  readonly student?: boolean;
  /** Where focus goes when it opens; the first focusable thing when not given. */
  readonly onOpenAutoFocus?: (event: Event) => void;
};

/**
 * A dialog (design system 10.7) on Radix's: focus moves in and stays, Escape and the close button
 * close it, and focus goes back to what opened it. On the admin side it is the plain `.ax-dlg`.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  sheet = false,
  children,
  footer,
  student = false,
  onOpenAutoFocus,
}: Readonly<DialogProps>): ReactNode {
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className={styles["backdrop"]} />
        <Radix.Content
          className={styles["dialog"]}
          data-sheet={sheet ? "true" : undefined}
          data-look={student ? "student" : undefined}
          onOpenAutoFocus={onOpenAutoFocus}
          aria-describedby={description === undefined ? undefined : "dialog-description"}
        >
          <div className={styles["head"]}>
            <Radix.Title className={styles["title"]}>{title}</Radix.Title>
            <Radix.Close className={styles["close"]} aria-label="Close">
              <X aria-hidden="true" strokeWidth={2.4} />
            </Radix.Close>
          </div>
          {description === undefined ? null : (
            <Radix.Description id="dialog-description" className={styles["description"]}>
              {description}
            </Radix.Description>
          )}
          <div className={styles["body"]}>{children}</div>
          {footer === undefined ? null : <div className={styles["foot"]}>{footer}</div>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
