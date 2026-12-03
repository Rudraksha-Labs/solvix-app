"use client";

import { useState, type ReactNode } from "react";

import { Dialog } from "@/components/dialog/dialog";
import { Button } from "@/components/form/button";
import type { AdminListItem } from "@/modules/accounts";

import { cancelInvite, deactivateAdmin, reactivateAdmin, sendInviteAgain } from "./actions";
import { useAdminForm } from "./use-admin-form";

/**
 * The actions on one row of the Admins page (prototype: Admins). Sending again and reactivating
 * happen at once; cancelling an invite and deactivating ask first, the safe choice first.
 */

type RowProps = { readonly item: AdminListItem };

export function SendAgain({ item }: Readonly<RowProps>): ReactNode {
  const form = useAdminForm(sendInviteAgain, "again");
  return (
    <form action={form.send}>
      <input type="hidden" name="inviteId" value={item.id} />
      <Button type="submit" variant="ghost" small disabled={form.pending}>
        {form.pending ? "Sending…" : "Send the code again"}
      </Button>
    </form>
  );
}

export function Reactivate({ item }: Readonly<RowProps>): ReactNode {
  const form = useAdminForm(reactivateAdmin, "reactivate");
  return (
    <form action={form.send}>
      <input type="hidden" name="adminId" value={item.id} />
      <Button type="submit" variant="ghost" small disabled={form.pending}>
        {form.pending ? "Reactivating…" : "Reactivate"}
      </Button>
    </form>
  );
}

type ConfirmProps = {
  readonly title: string;
  readonly body: string;
  readonly safe: string;
  readonly yes: string;
  readonly busy: string;
  readonly field: { readonly name: string; readonly value: string };
  readonly form: ReturnType<typeof useAdminForm>;
  readonly onClose: () => void;
};

function Confirm({
  title,
  body,
  safe,
  yes,
  busy,
  field,
  form,
  onClose,
}: Readonly<ConfirmProps>): ReactNode {
  const id = `confirm-${field.value}`;
  const footer = (
    <>
      <Button variant="ghost" small onClick={onClose}>
        {safe}
      </Button>
      <Button variant="danger" small type="submit" form={id} disabled={form.pending}>
        {form.pending ? busy : yes}
      </Button>
    </>
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      footer={footer}
    >
      <form id={id} action={form.send}>
        <input type="hidden" name={field.name} value={field.value} />
        <p>{body}</p>
      </form>
    </Dialog>
  );
}

export function CancelInvite({ item }: Readonly<RowProps>): ReactNode {
  const [open, setOpen] = useState(false);
  const close = (): void => {
    setOpen(false);
  };
  const form = useAdminForm(cancelInvite, "cancel", close);
  return (
    <>
      <Button
        variant="danger"
        small
        onClick={() => {
          setOpen(true);
        }}
      >
        Cancel the invite
      </Button>
      {open ? (
        <Confirm
          title={`Cancel the invite to ${item.email}?`}
          body="Their one-time code stops working. You can invite them again later."
          safe="Keep it"
          yes="Cancel the invite"
          busy="Cancelling…"
          field={{ name: "inviteId", value: item.id }}
          form={form}
          onClose={close}
        />
      ) : null}
    </>
  );
}

type DeactivateProps = RowProps & {
  readonly disabled: boolean;
  readonly describedBy: string | undefined;
};

export function Deactivate({ item, disabled, describedBy }: Readonly<DeactivateProps>): ReactNode {
  const [open, setOpen] = useState(false);
  const close = (): void => {
    setOpen(false);
  };
  const form = useAdminForm(deactivateAdmin, "deactivate", close);
  const name = item.name ?? item.email;
  return (
    <>
      <Button
        variant="danger"
        small
        disabled={disabled}
        aria-describedby={describedBy}
        onClick={() => {
          setOpen(true);
        }}
      >
        Deactivate
      </Button>
      {open ? (
        <Confirm
          title={`Deactivate ${name}?`}
          body={`${name} will not be able to open the admin panel. What they did stays in the histories. You can reactivate them later.`}
          safe="Not now"
          yes="Deactivate"
          busy="Deactivating…"
          field={{ name: "adminId", value: item.id }}
          form={form}
          onClose={close}
        />
      ) : null}
    </>
  );
}
