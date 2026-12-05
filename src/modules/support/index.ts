/**
 * The Support module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Support tickets and their messages: the Student's report with its context and
 * screenshot, replies, statuses (Open, In progress, Resolved), resolution notes.
 *
 * Interface, in words: Open a ticket; add a message; mark in progress; resolve; reopen; a
 * Student's tickets; all tickets with filters; one ticket; the count of open tickets.
 *
 * Built (ticket 41): keeping a screenshot (`keepScreenshot`); opening a ticket with its context,
 * the Test and question kept only when `contextOf` finds them the Student's own, limited per
 * Student and address (`openTicket`); a reply and a change of status by a Student on their own
 * ticket or by an Admin on any, each a Ticket message, an Admin's told to the Student signed
 * "Solvix Support" (`replyToTicket`, `changeTicketStatus`); the Student's tickets and one ticket
 * without any Admin's identity (`studentTickets`, `studentTicket`, `readTicket`, which also marks
 * its notifications read); a screenshot's short-lived address (`screenshotAddress`); and the count
 * of open tickets (`openTicketCount`).
 *
 * Built (ticket 42): the Admin's list, filtered by status, subject or Student
 * (`adminTickets`), and one ticket with which Admin did each thing (`adminTicket`). A ticket and
 * its messages are never deleted: the database refuses it (migration 0025).
 *
 * Ticket 43: the ticket waiting longest for the admin Overview (`oldestOpenTicket`).
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { adminTicket, adminTickets, oldestOpenTicket } from "./admin-reads";
export type { AdminMessage, AdminTicket, AdminTicketFilter, AdminTicketRow } from "./admin-reads";
export { changeTicketStatus, replyToTicket } from "./changes";
export type { ChangeResult, SupportActor } from "./changes";
export { SUPPORT_LIMITS } from "./limits";
export { keepScreenshot, openTicket } from "./open";
export type {
  ClaimedContext,
  KeepScreenshotResult,
  KeptContext,
  OpenTicketResult,
  SupportDeps,
} from "./open";
export {
  openTicketCount,
  readTicket,
  screenshotAddress,
  studentTicket,
  studentTickets,
} from "./reads";
export type {
  ShownBy,
  StudentMessage,
  StudentTicket,
  StudentTicketRow,
  TicketEvent,
} from "./reads";
export type { StatusChange, SupportRole } from "./rules";
