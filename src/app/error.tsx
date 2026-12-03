"use client";

import type { ReactNode } from "react";

import { SomethingWentWrong } from "@/components/ui/something-went-wrong";

import styles from "./standalone.module.css";

/** A page outside the Student frame that failed (story 264): the same kind message, alone. */
export default function RootError({ reset }: Readonly<{ reset: () => void }>): ReactNode {
  return (
    <main className={styles["standalone"]}>
      <SomethingWentWrong retry={reset} />
    </main>
  );
}
