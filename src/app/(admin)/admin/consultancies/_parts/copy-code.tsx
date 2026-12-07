"use client";

import { Copy } from "lucide-react";
import type { ReactNode } from "react";

import { useToast } from "@/components/toast/toast";

import styles from "./consultancies.module.css";

/**
 * Copy a Partner Code (story 194; prototype: Consultancies), said in a toast: a small copy sign
 * right beside the code, no word (owner, 6 December 2026); its name says what it copies.
 */
export function CopyCode({ code }: Readonly<{ code: string }>): ReactNode {
  const toast = useToast();
  return (
    <button
      type="button"
      className={styles["copy"]}
      title="Copy"
      aria-label={`Copy the Partner Code ${code}`}
      onClick={() => {
        navigator.clipboard.writeText(code).then(
          () => {
            toast.show(`Copied ${code}.`, "done");
          },
          () => {
            toast.show(`Could not copy. Select ${code} and copy it yourself.`, "failed");
          },
        );
      }}
    >
      <Copy aria-hidden="true" strokeWidth={2.2} />
    </button>
  );
}
