"use client";

import { FileText } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import type { MarkingToRead } from "@/modules/marking";

import styles from "./marking.module.css";
import { AI_MARKING } from "./words";

/**
 * The task and the Student's answer under a Marking (story 250): an Admin reads them to judge
 * the band. They open in a wide pop-up of their own, side by side on a wide screen (owner,
 * 6 December 2026). Shown as plain text, never as markup.
 */
export function MarkingText({
  marking,
  title,
}: Readonly<{ marking: MarkingToRead; title: string }>): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        small
        className={styles["readText"]}
        onClick={() => {
          setOpen(true);
        }}
      >
        <FileText aria-hidden="true" strokeWidth={2.2} />
        {AI_MARKING.readText}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} wide title={title}>
        <div className={styles["texts"]}>
          <section className={styles["text"]} aria-label={AI_MARKING.task}>
            <h3>{AI_MARKING.task}</h3>
            <p>{marking.taskText}</p>
          </section>
          <section className={styles["text"]} aria-label={AI_MARKING.answer}>
            <h3>{AI_MARKING.answer}</h3>
            <p>{marking.answer}</p>
          </section>
        </div>
      </Dialog>
    </>
  );
}
