"use client";

import { Mail } from "lucide-react";
import { useState, type ReactNode, type SubmitEvent } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import { TextField } from "@/components/form/text-field";
import { entriesToObject } from "@/lib/entry";
import { fieldMessages } from "@/lib/forms/accounts";
import { inviteForm } from "@/lib/forms/admins";

import { inviteAdmin } from "./actions";
import styles from "./admins.module.css";
import { useAdminForm } from "./use-admin-form";

/** Invite an Admin (story 176; prototype: Admins): the page's main action, in a dialog. */
export function InviteButton(): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ink"
        small
        onClick={() => {
          setOpen(true);
        }}
      >
        <Mail aria-hidden="true" strokeWidth={2.2} />
        Invite an Admin
      </Button>
      {open ? (
        <InviteDialog
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

/** The email checked in the browser first; a wrong one is not sent and says what to do. */
function checkEmail(event: SubmitEvent<HTMLFormElement>): string | undefined {
  const typed = entriesToObject(new FormData(event.currentTarget).entries());
  const problem = fieldMessages(inviteForm.schema, typed)["email"];
  if (problem !== undefined) event.preventDefault();
  return problem;
}

function InviteDialog({ onClose }: Readonly<{ onClose: () => void }>): ReactNode {
  const form = useAdminForm(inviteAdmin, "invite", onClose);
  const [typed, setTyped] = useState<string | undefined>(undefined);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Invite an Admin"
      footer={<InviteFooter pending={form.pending} onClose={onClose} />}
    >
      <form
        id="invite-admin"
        className={styles["form"]}
        noValidate
        action={form.send}
        onSubmit={(event) => {
          setTyped(checkEmail(event));
        }}
      >
        <TextField
          id="ad-email"
          name="email"
          type="email"
          label="Email"
          autoComplete="off"
          inputMode="email"
          error={typed ?? form.refusal ?? undefined}
        />
        <span className={styles["hint"]}>
          We send a one-time code. They choose their own password.
        </span>
      </form>
    </Dialog>
  );
}

function InviteFooter({
  pending,
  onClose,
}: Readonly<{ pending: boolean; onClose: () => void }>): ReactNode {
  return (
    <>
      <Button variant="ghost" small onClick={onClose}>
        Cancel
      </Button>
      <Button variant="ink" small type="submit" form="invite-admin" disabled={pending}>
        {pending ? "Sending…" : "Send the invite"}
      </Button>
    </>
  );
}
