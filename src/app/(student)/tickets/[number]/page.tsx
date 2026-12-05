import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { ticketNumberParam } from "@/lib/forms/support";
import { readTicket } from "@/modules/support";

import { currentUser } from "../../../_server/accounts";
import { markMyTicketFixed, reopenMyTicket, replyToMyTicket } from "../actions";
import { TicketView } from "../_parts/ticket-view";
import { ticketShown } from "../_parts/words";

export const metadata: Metadata = { title: "Your ticket · Solvix" };

const ACTS = { reply: replyToMyTicket, fixed: markMyTicketFixed, reopen: reopenMyTicket };

/**
 * One support ticket (ticket 41; stories 169 to 171 and 271): only the Student's own, anyone
 * else's or an unknown number is "not found". Opening it marks what Solvix Support said, and the
 * notifications about it, read.
 */
export default async function TicketPage({
  params,
}: Readonly<{ params: Promise<{ number: string }> }>): Promise<ReactNode> {
  const user = await currentUser();
  const number = ticketNumberParam.safeParse((await params).number);
  if (user === null || !number.success) notFound();
  const now = new Date();
  const ticket = await readTicket(getDatabase(), user.id, number.data, now);
  if (ticket === null) notFound();
  return <TicketView ticket={ticketShown(ticket, now)} acts={ACTS} />;
}
