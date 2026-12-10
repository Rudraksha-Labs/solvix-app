"use client";

import { useState, type MouseEvent, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";

import styles from "./requests.module.css";

/**
 * The waiting requests past the six oldest (owner, 6 December 2026): "See N more" at the top
 * right of the list,
 * opening a wide pop-up with their cards in three columns. Choosing one closes the pop-up; its review then opens in a
 * pop-up of its own, with Approve and Reject (the page decides that, from the address).
 */
export function OthersPopup({
  count,
  children,
}: Readonly<{ count: number; children: ReactNode }>): ReactNode {
  const [open, setOpen] = useState(false);
  const chosen = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target instanceof Element && event.target.closest("a") !== null) setOpen(false);
  };
  return (
    <>
      <Button
        variant="ghost"
        small
        onClick={() => {
          setOpen(true);
        }}
      >
        See {String(count)} more
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Other waiting requests" wide>
        <div className={styles["others"]} onClickCapture={chosen}>
          {children}
        </div>
      </Dialog>
    </>
  );
}
