import { z } from "zod";

import { defineForm } from "@/lib/entry";

import { codeField, emailField, nameField, newPasswordField } from "./accounts";

/**
 * The forms of the Admins page and of joining as an Admin (ticket 08; stories 176 and 177). One
 * schema each, used by the page and checked again by the server (ADR 0010). Safe in the browser.
 */

/** Invite an Admin: only the email; they choose their own name and password. */
export const inviteForm = defineForm(z.strictObject({ email: emailField }));

/** Send an invite's code again, or cancel it. */
export const inviteIdForm = defineForm(z.strictObject({ inviteId: z.uuid() }));

/** Deactivate or reactivate an Admin. */
export const adminIdForm = defineForm(z.strictObject({ adminId: z.uuid() }));

/** Join as an Admin with the code from the invite. */
export const joinAdminForm = defineForm(
  z.strictObject({
    email: emailField,
    code: codeField,
    name: nameField,
    password: newPasswordField,
  }),
);
