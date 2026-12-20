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
  /** Inside a running test: it appears without moving (design system 11.4). */
  readonly still?: boolean;
  /** Where focus goes when it opens; the first focusable thing when not given. */
  readonly onOpenAutoFocus?: (event: Event) => void;
  /** Where focus goes when it closes, when it was not opened by a trigger of its own. */
  readonly onCloseAutoFocus?: ((event: Event) => void) | undefined;
  /** The Help panel (10.19): a sheet on a phone, a panel above the Help button from 700 px. */
  readonly help?: boolean;
  /** A whole record to read and decide on (a Premium Request, a Marking, a task and its answer). */
  readonly wide?: boolean;
  /**
   * A long list (decision 186, "Show all"): the dialog keeps its height and only its body scrolls,
   * so the title, the close button and the footer stay in view.
   */
  readonly tall?: boolean;
  /** A picture enlarged (owner, 8 December 2026): the dialog fills the screen, all on a phone. */
  readonly picture?: boolean;
  /**
   * The payment pop-up (Payment Methods work, decision 243): as tall as its content up to the
   * screen, and it never scrolls; what is inside fits itself to the room.
   */
  readonly pay?: boolean;
};

/** The title, its close button and the line under it. */
function Head({
  title,
  description,
}: Readonly<{ title: string; description: string | undefined }>): ReactNode {
  return (
    <>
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
    </>
  );
}

/**
 * A dialog (design system 10.7) on Radix's: focus moves in and stays, Escape and the close button
 * close it, and focus goes back to what opened it. On the admin side it is the plain `.ax-dlg`.
 */
/** The data attributes that pick the dialog's look (10.7, 10.19, 11.4). */
function looksOf(props: Readonly<DialogProps>) {
  return {
    "data-sheet": props.sheet === true ? "true" : undefined,
    "data-look": props.student === true ? "student" : undefined,
    "data-still": props.still === true ? "true" : undefined,
    "data-place": props.help === true ? "help" : undefined,
    "data-wide": props.wide === true ? "true" : undefined,
    "data-tall": props.tall === true ? "true" : undefined,
    "data-picture": props.picture === true ? "true" : undefined,
    "data-pay": props.pay === true ? "true" : undefined,
  };
}

export function Dialog(props: Readonly<DialogProps>): ReactNode {
  const { description, footer } = props;
  const looks = looksOf(props);
  return (
    <Radix.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className={styles["backdrop"]} data-place={looks["data-place"]} />
        <Radix.Content
          className={styles["dialog"]}
          {...looks}
          onOpenAutoFocus={props.onOpenAutoFocus}
          onCloseAutoFocus={props.onCloseAutoFocus}
          aria-describedby={description === undefined ? undefined : "dialog-description"}
        >
          <Head title={props.title} description={description} />
          <div className={styles["body"]}>{props.children}</div>
          {footer === undefined ? null : <div className={styles["foot"]}>{footer}</div>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
