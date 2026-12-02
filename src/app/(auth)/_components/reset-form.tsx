"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useActionState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { PasswordField } from "@/components/form/password-field";
import { TextField } from "@/components/form/text-field";
import { resetForm } from "@/lib/forms/accounts";

import { chooseNewPassword, clearResetEmail, sendResetCodeAgain } from "../reset-actions";
import styles from "./auth-form.module.css";
import { Notice } from "./notice";
import { refusalText } from "./refusal";
import { useCheckedForm } from "./use-checked-form";

const PROBLEMS: Readonly<Record<string, string>> = {
  wrong: "That code is not right. Check the email, or send the code again.",
  expired: "That code has expired. Send the code again for a new one.",
  "too-many": "Too many tries with this code. Send the code again for a new one.",
  invalid: "Check the fields below and try again.",
  "no-email": "This page was open too long. Use another email to start again.",
};

/** "Send the code again": a new code, and the old one stops working. */
function SendAgain({ email }: Readonly<{ email: string }>): ReactNode {
  const [state, send, pending] = useActionState(sendResetCodeAgain, null);
  const refusal = refusalText(state, PROBLEMS);
  return (
    <form action={send} className={styles["again"]}>
      <span>No email?</span>
      <Button type="submit" variant="link" disabled={pending}>
        {pending ? "Sending…" : "Send the code again"}
      </Button>
      {refusal === null ? null : <Notice kind="bad">{refusal}</Notice>}
      {state?.ok === true && refusal === null ? (
        <Notice kind="ok">If {email} has a Solvix account, a new code is on its way.</Notice>
      ) : null}
    </form>
  );
}

/** "Use another email": back to the first step. */
function AnotherEmail(): ReactNode {
  const [, clear, pending] = useActionState(clearResetEmail, null);
  return (
    <form action={clear} className={styles["again"]}>
      <span>Wrong email?</span>
      <Button type="submit" variant="link" disabled={pending}>
        Use another email
      </Button>
    </form>
  );
}

function CodeAndPassword({ email }: Readonly<{ email: string }>): ReactNode {
  const form = useCheckedForm(resetForm.schema, chooseNewPassword);
  const refusal = refusalText(form.state, PROBLEMS);
  return (
    <form className={styles["form"]} noValidate onSubmit={form.onSubmit} action={form.action}>
      <div className={styles["head"]}>
        <h1>Choose a new password</h1>
        <p>
          If <b>{email}</b> has a Solvix account, we sent a 6-digit code to it. It works for 30
          minutes. A new password logs you out on every other device.
        </p>
      </div>
      {refusal === null ? null : <Notice kind="bad">{refusal}</Notice>}
      <TextField
        id="rp-code"
        name="code"
        label="Code"
        className={styles["code"]}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        placeholder="123456"
        error={form.errors["code"]}
      />
      <PasswordField
        id="rp-pw"
        name="password"
        label="New password"
        autoComplete="new-password"
        showRule
        error={form.errors["password"]}
      />
      <Button type="submit" wide disabled={form.pending}>
        {form.pending ? "Saving…" : "Save my new password"}
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Button>
    </form>
  );
}

/** Forgot password, second step (stories 12 and 13): the code and a new password. */
export function ResetForm({ email }: Readonly<{ email: string }>): ReactNode {
  return (
    <div className={styles["form"]}>
      <CodeAndPassword email={email} />
      <SendAgain email={email} />
      <AnotherEmail />
      <p className={styles["alt"]}>
        Remembered it? <Link href="/login">Log in</Link>
      </p>
    </div>
  );
}
