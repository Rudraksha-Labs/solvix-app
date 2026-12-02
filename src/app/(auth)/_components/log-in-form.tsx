"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/form/button";
import { PasswordField } from "@/components/form/password-field";
import { TextField } from "@/components/form/text-field";
import { logInForm } from "@/lib/forms/accounts";

import { logIn } from "../actions";
import styles from "./auth-form.module.css";
import { Notice } from "./notice";
import { isRefused, useCheckedForm } from "./use-checked-form";

/** Log in (prototype: Sign up, its log-in side; story 9), then back where the visitor was going. */
export function LogInForm({ next }: Readonly<{ next: string }>): ReactNode {
  const form = useCheckedForm(logInForm.schema, logIn);
  return (
    <form className={styles["form"]} noValidate onSubmit={form.onSubmit} action={form.action}>
      <div className={styles["head"]}>
        <h1>Welcome back</h1>
        <p>Log in to carry on where you stopped.</p>
      </div>
      {isRefused(form.state) ? (
        <Notice kind="bad">That email and password do not match. Check them and try again.</Notice>
      ) : null}
      <input type="hidden" name="next" value={next} />
      <TextField
        id="li-email"
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        inputMode="email"
        placeholder="you@example.com"
        error={form.errors["email"]}
      />
      <PasswordField
        id="li-pw"
        name="password"
        label="Password"
        autoComplete="current-password"
        error={form.errors["password"]}
      />
      <Button type="submit" wide disabled={form.pending}>
        {form.pending ? "Logging in…" : "Log in"}
        <ArrowRight aria-hidden="true" strokeWidth={2.4} />
      </Button>
      <p className={styles["alt"]}>
        New to Solvix? <Link href="/signup">Create an account</Link>
      </p>
    </form>
  );
}
