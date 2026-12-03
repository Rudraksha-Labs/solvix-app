"use client";

import { useRef, useState, type ReactNode, type SubmitEvent } from "react";

import { Button } from "@/components/form/button";
import { PasswordField } from "@/components/form/password-field";
import { TextField } from "@/components/form/text-field";
import type { ActionResult } from "@/lib/entry/server";
import { fieldMessages } from "@/lib/forms/accounts";
import { goalForm, nameForm, passwordForm } from "@/lib/forms/student-settings";

import { Notice } from "../../../(auth)/_components/notice";
import styles from "./settings.module.css";
import { useSave } from "./use-save";
import { WRONG_PASSWORD } from "./words";

/**
 * The forms of the Settings page (ticket 12; prototype: Settings): the name, the password, and
 * the Goal. Each is checked here with the server's own schema first, so a field says at once what
 * to do and nothing wrong is sent; then it saves on its own and the section says "Saved".
 */

type Refusal = { readonly ok: false; readonly reason: string; readonly retryAfterSeconds?: number };
type Action<V, R = { readonly ok: true }> = (values: V) => Promise<ActionResult<R | Refusal>>;
type Errors = Readonly<Record<string, string>>;

/**
 * Check the form's values with its schema: each wrong field gets its message and the first takes
 * the focus; only right values are passed on to be sent.
 */
function submitChecked(
  event: SubmitEvent<HTMLFormElement>,
  schema: Parameters<typeof fieldMessages>[0],
  showErrors: (errors: Errors) => void,
  send: (values: Readonly<Record<string, string>>) => void,
): void {
  event.preventDefault();
  const form = event.currentTarget;
  const values: Record<string, string> = {};
  new FormData(form).forEach((value, name) => {
    values[name] = typeof value === "string" ? value : "";
  });
  const errors = fieldMessages(schema, values);
  showErrors(errors);
  const first = Object.keys(errors)[0];
  if (first === undefined) send(values);
  else form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
}

/** Profile › name (story 16). */
export function NameForm({
  name,
  save,
}: Readonly<{ name: string; save: Action<{ name: string }> }>): ReactNode {
  const [errors, setErrors] = useState<Errors>({});
  const saving = useSave(save);
  return (
    <form
      className={styles["form"]}
      noValidate
      onSubmit={(event) => {
        submitChecked(event, nameForm.schema, setErrors, (values) => {
          void saving.send({ name: values["name"] ?? "" });
        });
      }}
    >
      <TextField
        id="st-name"
        name="name"
        label="Your name"
        autoComplete="name"
        defaultValue={name}
        error={errors["name"]}
      />
      {saving.problem === "" ? null : <Notice kind="bad">{saving.problem}</Notice>}
      <Button type="submit" small disabled={saving.pending}>
        {saving.pending ? "Saving…" : "Save my name"}
      </Button>
    </form>
  );
}

/** Password (story 17): the current one, then a new one; other devices are logged out. */
export function PasswordForm({
  change,
}: Readonly<{ change: Action<{ currentPassword: string; newPassword: string }> }>): ReactNode {
  const [errors, setErrors] = useState<Errors>({});
  const box = useRef<HTMLFormElement>(null);
  const saving = useSave(change);
  const wrong = saving.problem === WRONG_PASSWORD;
  return (
    <form
      ref={box}
      className={styles["form"]}
      noValidate
      onSubmit={(event) => {
        submitChecked(event, passwordForm.schema, setErrors, (values) => {
          const sent = {
            currentPassword: values["currentPassword"] ?? "",
            newPassword: values["newPassword"] ?? "",
          };
          void saving.send(sent, "Password changed").then((saved) => {
            if (saved) box.current?.reset();
          });
        });
      }}
    >
      <PasswordFields errors={errors} wrong={wrong} />
      {saving.problem === "" || wrong ? null : <Notice kind="bad">{saving.problem}</Notice>}
      <p className={styles["muted"]}>Changing it logs you out of your other devices.</p>
      <Button type="submit" small disabled={saving.pending}>
        {saving.pending ? "Changing…" : "Change my password"}
      </Button>
    </form>
  );
}

function PasswordFields({
  errors,
  wrong,
}: Readonly<{ errors: Errors; wrong: boolean }>): ReactNode {
  return (
    <>
      <PasswordField
        id="st-pw0"
        name="currentPassword"
        label="Current password"
        autoComplete="current-password"
        error={errors["currentPassword"] ?? (wrong ? WRONG_PASSWORD : undefined)}
      />
      <PasswordField
        id="st-pw1"
        name="newPassword"
        label="New password"
        autoComplete="new-password"
        showRule
        error={errors["newPassword"]}
      />
    </>
  );
}

/** "Log out of other devices" (story 17). */
export function LogOutOthers({
  logOut,
}: Readonly<{
  logOut: Action<Record<string, never>, { readonly ok: true; readonly loggedOut: number }>;
}>): ReactNode {
  const saving = useSave(logOut);
  return (
    <>
      {saving.problem === "" ? null : <Notice kind="bad">{saving.problem}</Notice>}
      <Button
        variant="ghost"
        small
        disabled={saving.pending}
        onClick={() => {
          void saving.send({}, "Other devices logged out");
        }}
      >
        {saving.pending ? "Logging out…" : "Log out of other devices"}
      </Button>
    </>
  );
}

type GoalValues = { readonly targetBand: string; readonly examDate: string };

/** Goal (story 18): a target band from the list and an exam date after today. */
export function GoalForm({
  goal,
  bands,
  firstDay,
  save,
}: Readonly<{
  goal: GoalValues;
  bands: readonly string[];
  /** The first exam date allowed (tomorrow, in Nepal time), for the date picker. */
  firstDay: string;
  save: Action<GoalValues>;
}>): ReactNode {
  const [errors, setErrors] = useState<Errors>({});
  const saving = useSave(save);
  return (
    <form
      className={`${styles["form"] ?? ""} ${styles["two"] ?? ""}`}
      noValidate
      onSubmit={(event) => {
        submitChecked(event, goalForm.schema, setErrors, (values) => {
          void saving.send({
            targetBand: values["targetBand"] ?? "",
            examDate: values["examDate"] ?? "",
          });
        });
      }}
    >
      <BandField bands={bands} chosen={goal.targetBand} error={errors["targetBand"]} />
      <DateField firstDay={firstDay} chosen={goal.examDate} error={errors["examDate"]} />
      {saving.problem === "" ? null : <Notice kind="bad">{saving.problem}</Notice>}
      <Button type="submit" small disabled={saving.pending}>
        {saving.pending ? "Saving…" : "Save my goal"}
      </Button>
    </form>
  );
}

function DateField({
  firstDay,
  chosen,
  error,
}: Readonly<{ firstDay: string; chosen: string; error: string | undefined }>): ReactNode {
  return (
    <TextField
      id="st-date"
      name="examDate"
      type="date"
      label="Exam date"
      min={firstDay}
      defaultValue={chosen}
      error={error}
    />
  );
}

function BandField({
  bands,
  chosen,
  error,
}: Readonly<{ bands: readonly string[]; chosen: string; error: string | undefined }>): ReactNode {
  return (
    <div className={styles["field"]}>
      <label htmlFor="st-band">Target Band Score</label>
      <select
        id="st-band"
        name="targetBand"
        className={styles["select"]}
        defaultValue={chosen}
        aria-invalid={error === undefined ? undefined : "true"}
        aria-describedby={error === undefined ? undefined : "st-band-error"}
      >
        <option value="">Not set yet</option>
        {bands.map((band) => (
          <option key={band} value={band}>
            {band}
          </option>
        ))}
      </select>
      {error === undefined ? null : (
        <span id="st-band-error" className={styles["err"]}>
          {error}
        </span>
      )}
    </div>
  );
}
