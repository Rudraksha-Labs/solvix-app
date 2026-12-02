"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import { TextField } from "@/components/form/text-field";
import { forgotForm } from "@/lib/forms/accounts";

import { askForResetCode } from "../reset-actions";
import styles from "./auth-form.module.css";
import { Notice } from "./notice";
import { refusalText } from "./refusal";
import { useCheckedForm } from "./use-checked-form";

/** "6-digit" with a hyphen that never breaks the line. */
const SIX_DIGIT = "6\u2011digit";
const PROBLEMS = { invalid: "Type an email address, like you@example.com." };

/**
 * Forgot password, first step (story 12): the email to send a 6-digit code to. The next step
 * looks the same whether or not the address has an account.
 */
export function ForgotForm(): ReactNode {
  const form = useCheckedForm(forgotForm.schema, askForResetCode);
  const refusal = refusalText(form.state, PROBLEMS);
  return (
    <form className={styles["form"]} noValidate onSubmit={form.onSubmit} action={form.action}>
      <div className={styles["head"]}>
        <h1>Forgot your password?</h1>
        <p>
          Type the email you signed up with. We will send you a {SIX_DIGIT} code to choose a new
          one.
        </p>
      </div>
      {refusal === null ? null : <Notice kind="bad">{refusal}</Notice>}
      <TextField
        id="fp-email"
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        inputMode="email"
        placeholder="you@example.com"
        error={form.errors["email"]}
      />
      <Button type="submit" wide disabled={form.pending}>
        {form.pending ? "Sending…" : "Send the code"}
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Button>
      <p className={styles["alt"]}>
        Remembered it? <Link href="/login">Log in</Link>
      </p>
    </form>
  );
}
