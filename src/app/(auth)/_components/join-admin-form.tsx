"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import { PasswordField } from "@/components/form/password-field";
import { TextField } from "@/components/form/text-field";
import { joinAdminForm } from "@/lib/forms/admins";

import { joinAsAdmin } from "../admin-join-actions";
import styles from "./auth-form.module.css";
import { Notice } from "./notice";
import { refusalText } from "./refusal";
import { useCheckedForm } from "./use-checked-form";

const PROBLEMS: Readonly<Record<string, string>> = {
  wrong: "That email and code do not match an invite. Check the email you were sent.",
  expired: "That code has expired. Ask the Admin who invited you to send the code again.",
  "too-many": "Too many tries with this code. Ask the Admin who invited you to send it again.",
  taken: "This email already has a Solvix account. Ask the Admin who invited you.",
  invalid: "Check the fields below and try again.",
};

type Errors = Readonly<Record<string, string>>;

function InviteFields({ errors }: Readonly<{ errors: Errors }>): ReactNode {
  return (
    <>
      <TextField
        id="ja-email"
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        inputMode="email"
        placeholder="you@example.com"
        error={errors["email"]}
      />
      <TextField
        id="ja-code"
        name="code"
        label="Code"
        className={styles["code"]}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        placeholder="123456"
        error={errors["code"]}
      />
    </>
  );
}

function OwnFields({ errors }: Readonly<{ errors: Errors }>): ReactNode {
  return (
    <>
      <TextField
        id="ja-name"
        name="name"
        label="Your name"
        autoComplete="name"
        error={errors["name"]}
      />
      <PasswordField
        id="ja-pw"
        name="password"
        label="Choose a password"
        autoComplete="new-password"
        showRule
        error={errors["password"]}
      />
    </>
  );
}

/** Join as an Admin (story 176): the code from the invite, then the person's own name and password. */
export function JoinAdminForm(): ReactNode {
  const form = useCheckedForm(joinAdminForm.schema, joinAsAdmin);
  const refusal = refusalText(form.state, PROBLEMS);
  return (
    <form className={styles["form"]} noValidate onSubmit={form.onSubmit} action={form.action}>
      <div className={styles["head"]}>
        <h1>Join as an Admin</h1>
        <p>
          Type the email you were invited at and the 6-digit code from the invite. Then choose your
          own password. The code works once, for 48 hours.
        </p>
      </div>
      {refusal === null ? null : <Notice kind="bad">{refusal}</Notice>}
      <InviteFields errors={form.errors} />
      <OwnFields errors={form.errors} />
      <Button type="submit" wide disabled={form.pending}>
        {form.pending ? "Joining…" : "Join Solvix"}
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Button>
      <p className={styles["alt"]}>
        Already joined? <Link href="/login">Log in</Link>
      </p>
    </form>
  );
}
