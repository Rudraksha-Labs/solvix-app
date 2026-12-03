import type { Metadata } from "next";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../_server/admin";
import { accounts } from "../../../_server/accounts";
import { AdminPageHead } from "../_components/admin-page";
import { AdminsList } from "./admins-list";
import { InviteButton } from "./invite-dialog";

export const metadata: Metadata = { title: "Admins" };

/**
 * Admins (stories 176 and 177; prototype: Admin, Admins): every Admin and invite with its state in
 * words; invite by email, send the code again or cancel, deactivate (never yourself or the last
 * active Admin, with the reason beside the button) and reactivate.
 */
export default async function AdminsPage(): Promise<ReactNode> {
  const admin = await requireAdmin();
  const listed = await accounts().listAdmins(admin);
  const admins = listed.ok ? listed.admins : [];
  return (
    <>
      <AdminPageHead
        title="Admins"
        line="Every Admin can do everything here."
        action={<InviteButton />}
      />
      <AdminsList admins={admins} />
    </>
  );
}
