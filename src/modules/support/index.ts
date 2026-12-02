/**
 * The Support module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Support tickets and their messages: the Student's report with its context and
 * screenshot, replies, statuses (Open, In progress, Resolved), resolution notes.
 *
 * Interface, in words: Open a ticket; add a message; mark in progress; resolve; reopen; a
 * Student's tickets; all tickets with filters; one ticket; the count of open tickets.
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`). Empty until the ticket that builds it.
 */
export {};
