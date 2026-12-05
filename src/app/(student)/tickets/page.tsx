import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { studentTickets } from "@/modules/support";

import { currentUser } from "../../_server/accounts";
import { TicketsList } from "./_parts/tickets-list";
import { rowShown } from "./_parts/words";

export const metadata: Metadata = { title: "My tickets · Solvix" };

/**
 * My tickets (ticket 41; story 169): the Student's own support tickets, newest first, read on the
 * server; reached from the profile menu and from "Report a problem".
 */
export default async function MyTicketsPage(): Promise<ReactNode> {
  const user = await currentUser();
  if (user === null) notFound();
  const now = new Date();
  const rows = await studentTickets(getDatabase(), user.id);
  return <TicketsList rows={rows.map((row) => rowShown(row, now))} />;
}
