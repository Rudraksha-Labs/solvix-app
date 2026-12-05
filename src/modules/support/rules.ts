import type { TicketStatus } from "@/lib/forms/support";

/**
 * The ticket status rules (spec, Support; decision 129), pure: a new ticket is Open; an Admin may
 * mark it In progress; an Admin resolves it with a note (required), or the Student does with
 * "This is fixed"; either may reopen a resolved ticket, which makes it Open again. The Student
 * replies while it is not resolved; an Admin may reply at any time.
 */

export type SupportRole = "student" | "admin";

export type StatusChange =
  | { readonly to: "in-progress" }
  | { readonly to: "resolved"; readonly note?: string | undefined }
  | { readonly to: "open" };

const FROM: Readonly<Record<StatusChange["to"], readonly TicketStatus[]>> = {
  "in-progress": ["open"],
  resolved: ["open", "in-progress"],
  open: ["resolved"],
};

function roleMay(change: StatusChange, role: SupportRole): boolean {
  if (change.to === "in-progress") return role === "admin";
  if (change.to === "resolved" && role === "admin") return (change.note ?? "").trim() !== "";
  return true;
}

/** Whether this person may make this change to a ticket with this status now. */
export function mayChangeStatus(
  status: TicketStatus,
  change: StatusChange,
  role: SupportRole,
): boolean {
  return FROM[change.to].includes(status) && roleMay(change, role);
}

/** Whether this person may add a reply to a ticket with this status now. */
export function mayReply(status: TicketStatus, role: SupportRole): boolean {
  return role === "admin" || status !== "resolved";
}

/** A ticket's title: the first line of what happened, at most 120 characters. */
export function titleOf(text: string): string {
  const first =
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line !== "") ?? "";
  return first.length > 120 ? `${first.slice(0, 119).trimEnd()}…` : first;
}

/**
 * Words a notification may carry (Notifications refuses markup and control characters): the
 * text on one line, without "<" and ">", at most `max` characters.
 */
export function noticeWords(text: string, max: number): string {
  const plain = text
    .replace(/[<>]/g, "")
    .replace(/\p{Cc}+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}
