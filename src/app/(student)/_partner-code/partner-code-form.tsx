"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { TextField } from "@/components/form/text-field";

import styles from "./partner-code.module.css";
import { usePartnerCode, type SendCode } from "./use-partner-code";

/**
 * Settings › Consultancy's box to add a Partner Code (story 19): the way back for a Student who
 * skipped the pop-up. A known code leaves the link waiting, and the section is drawn again by the
 * server to show it so; an unknown one is said under the field.
 */
export function PartnerCodeForm({ send }: Readonly<{ send: SendCode }>): ReactNode {
  const form = usePartnerCode(send, "settings");
  const router = useRouter();
  useEffect(() => {
    if (form.accepted !== null) router.refresh();
  }, [form.accepted, router]);
  return (
    <form className={styles["form"]} noValidate onSubmit={form.submit}>
      <TextField
        id="st-code"
        name="code"
        label="Partner Code"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={40}
        placeholder="For example HIMAL26"
        className={styles["code"]}
        error={form.problem === "" ? undefined : form.problem}
      />
      <Button type="submit" small disabled={form.pending} className={styles["send"]}>
        {form.pending ? "Sending…" : "Send this code"}
      </Button>
    </form>
  );
}
