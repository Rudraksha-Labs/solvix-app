/**
 * The Consultancies module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Consultancies, Partner Codes, Consultancy Links.
 *
 * Interface, in words: Check a code; ask for a link; approve or reject a link (approval asks
 * Premium to start the Trial); list and count. Built so far (ticket 13): add and edit a
 * Consultancy and its one Partner Code (never changed once used), switch the code off and on,
 * list them with how many Students joined, a Consultancy's Students, and a Student entering a code
 * (checked at once, limited, leaving the link waiting and telling them) and their link as it
 * stands. Ticket 15: the waiting links and their count, approving (which asks Premium to start
 * the Trial) and rejecting with a reason, the decided links, and each Consultancy's waiting and
 * linked Students.
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { addConsultancy, editConsultancy, switchPartnerCode } from "./consultancies";
export type {
  AddConsultancyResult,
  EditConsultancyResult,
  SwitchCodeResult,
} from "./consultancies";
export { consultancyDetail, consultancyLinksOf, listConsultancies } from "./reads";
export type { ConsultancyDetail, ConsultancyLinkItem, ConsultancyListItem } from "./reads";
export { askForLink, studentLink } from "./links";
export type { AskForLinkDeps, AskForLinkResult, StudentLink } from "./links";
export { CONSULTANCY_LIMITS } from "./limits";
export { openLinksOf, studentLinkIds } from "./students";
export type { OpenLink } from "./students";
export {
  approveLink,
  decidedLinks,
  linkFigures,
  rejectLink,
  waitingLinkCount,
  waitingLinks,
} from "./decide";
export type {
  ApproveLinkResult,
  DecidedLink,
  LinkDecision,
  LinkFigures,
  RejectLinkResult,
  WaitingLink,
} from "./decide";
