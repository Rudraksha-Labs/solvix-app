"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import { PasswordField } from "@/components/form/password-field";
import { TextField } from "@/components/form/text-field";
import { signUpForm } from "@/lib/forms/accounts";

import { signUp } from "../actions";
import styles from "./auth-form.module.css";
import { Notice } from "./notice";
import { refusalText } from "./refusal";
import { useCheckedForm } from "./use-checked-form";

const PROBLEMS = { invalid: "Check the fields below and try again." };

type Errors = Readonly<Record<string, string>>;

function SignUpFields({ errors }: Readonly<{ errors: Errors }>): ReactNode {
  return (
    <>
      <TextField
        id="su-name"
        name="name"
        label="Your name"
        autoComplete="name"
        placeholder="Sita Gurung"
        error={errors["name"]}
      />
      <TextField
        id="su-email"
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        inputMode="email"
        placeholder="you@example.com"
        error={errors["email"]}
      />
      <PasswordField
        id="su-pw"
        name="password"
        label="Password"
        autoComplete="new-password"
        showRule
        error={errors["password"]}
      />
    </>
  );
}

/**
 * Create your account (prototype: Sign up; stories 1 and 7): a name, an email and a password, and
 * nothing else: no Partner Code (asked later, in a pop-up) and no promise of free mocks.
 */
export function SignUpForm(): ReactNode {
  const form = useCheckedForm(signUpForm.schema, signUp);
  const refusal = refusalText(form.state, PROBLEMS);
  return (
    <form className={styles["form"]} noValidate onSubmit={form.onSubmit} action={form.action}>
      <div className={styles["head"]}>
        <h1>Create your account</h1>
      </div>
      {refusal === null ? null : <Notice kind="bad">{refusal}</Notice>}
      <SignUpFields errors={form.errors} />
      <Button type="submit" wide disabled={form.pending}>
        {form.pending ? "Creating your account…" : "Create my account"}
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Button>
      <p className={styles["alt"]}>
        Already have an account? <Link href="/login">Log in instead</Link>
      </p>
    </form>
  );
}
