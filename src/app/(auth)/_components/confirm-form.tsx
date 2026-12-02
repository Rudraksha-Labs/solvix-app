"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useActionState, type ReactNode } from "react";

import { Button } from "@/components/form/button";
import { TextField } from "@/components/form/text-field";
import { confirmForm } from "@/lib/forms/accounts";

import { confirmEmail, sendCodeAgain } from "../actions";
import styles from "./auth-form.module.css";
import { Notice } from "./notice";
import { refusalText } from "./refusal";
import { useCheckedForm } from "./use-checked-form";

const PROBLEMS: Readonly<Record<string, string>> = {
  wrong: "That code is not right. Check the email, or send the code again.",
  expired: "That code has expired. Send the code again for a new one.",
  "too-many": "Too many tries with this code. Send the code again for a new one.",
  "no-email": "We do not know which email to confirm. Create your account or log in again.",
};

/** "Send the code again" (story 5): a new code, and the old one stops working. */
function SendAgain({ email }: Readonly<{ email: string }>): ReactNode {
  const [state, send, pending] = useActionState(sendCodeAgain, null);
  const refusal = refusalText(state, PROBLEMS);
  return (
    <form action={send} className={styles["again"]}>
      <span>No email?</span>
      <Button type="submit" variant="link" disabled={pending}>
        {pending ? "Sending…" : "Send the code again"}
      </Button>
      {refusal === null ? null : <Notice kind="bad">{refusal}</Notice>}
      {state?.ok === true && refusal === null ? (
        <Notice kind="ok">We sent a new code to {email}.</Notice>
      ) : null}
    </form>
  );
}

function CodeForm({ email }: Readonly<{ email: string }>): ReactNode {
  const form = useCheckedForm(confirmForm.schema, confirmEmail);
  const refusal = refusalText(form.state, PROBLEMS);
  return (
    <form className={styles["form"]} noValidate onSubmit={form.onSubmit} action={form.action}>
      <div className={styles["head"]}>
        <h1>Confirm your email</h1>
        <p>
          We sent a 6-digit code to <b>{email}</b>. It works for 30 minutes.
        </p>
      </div>
      {refusal === null ? null : <Notice kind="bad">{refusal}</Notice>}
      <TextField
        id="cf-code"
        name="code"
        label="Code"
        className={styles["code"]}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        placeholder="123456"
        error={form.errors["code"]}
      />
      <Button type="submit" wide disabled={form.pending}>
        {form.pending ? "Checking…" : "Confirm my email"}
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Button>
    </form>
  );
}

/**
 * Confirm your email with the 6-digit code (story 5). A Student may look around first and is
 * asked again before their first test (story 6).
 */
export function ConfirmForm({
  email,
  loggedIn,
}: Readonly<{ email: string; loggedIn: boolean }>): ReactNode {
  return (
    <div className={styles["form"]}>
      <CodeForm email={email} />
      <SendAgain email={email} />
      <p className={styles["alt"]}>
        {loggedIn ? (
          <Link href="/">Look around first</Link>
        ) : (
          <>
            Want to look around first? <Link href="/login">Log in</Link>
          </>
        )}
      </p>
    </div>
  );
}
