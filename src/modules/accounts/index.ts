/**
 * The Accounts module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Sign-up, email confirmation, login, password reset, sessions, Admin
 * invitations, roles, the Student's Goal, email choices and appearance, and whether the Partner
 * Code pop-up has been shown. Built on Better Auth, which is reached only through this module.
 *
 * Interface, in words: Create an account; confirm; who is this request; log out other devices;
 * set the Goal; should the Partner Code pop-up show, and record that it was shown; invite and
 * deactivate an Admin. Built so far (tickets 06 to 08): sign up, confirm with the code and send
 * it again, log in, log out, who is this request, may this person start a test, reset a
 * forgotten password with a code (every try is slowed down when there are too many), the first
 * Admin from the deploy values, and inviting, deactivating and reactivating Admins; every active
 * Student's id (ticket 11); and the Student's Settings (ticket 12): the name, the Goal, the theme
 * and animations, the new Tests email (and the choices Mail asks for), changing the password,
 * the devices logged in and logging out of the others. Ticket 13: whether the Partner Code
 * pop-up is due and recording that it was shown, and Students' names and emails by id. Ticket 15:
 * Admins' names by id. Ticket 40: finding Students for the Admin, one Student's account, and
 * deactivating or reactivating it.
 *
 * Its tables live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`).
 */
export { createAccounts, mayStartTests } from "./accounts";
export { createFirstAdmin } from "./admin-user";
export { activeAdminEmails, adminNamesByIds, allStudentIds, newTestsRecipients } from "./students";
export type { NewTestsRecipient } from "./students";
export { partnerCodeAskDue, recordPartnerCodeAsked, studentsByIds } from "./partner-code-ask";
export type { StudentSummary } from "./partner-code-ask";
export {
  emailChoicesFrom,
  renameStudent,
  saveAnimations,
  saveEmailChoices,
  saveGoal,
  saveTheme,
  studentAppearance,
  studentEmailChoices,
  studentGoal,
  studentProfile,
} from "./student-settings";
export type {
  Appearance,
  EmailChoicesKept,
  SettingRefused,
  SettingSaved,
  StudentProfile,
} from "./student-settings";
export { findStudents, setStudentActive, studentAccount } from "./students-admin";
export type {
  FindStudentsInput,
  FoundStudents,
  SetActiveInput,
  SetActiveResult,
  StudentAccount,
  StudentListRow,
} from "./students-admin";
export { deviceWords } from "./devices";
export type { ChangePasswordResult, Device, LogOutOthersResult } from "./devices";
export type { FirstAdminDeps, FirstAdminOutcome } from "./admin-user";
export type { AdminList, AdminListItem, AdminState } from "./admins";
export { INVITE_SECONDS } from "./invites";
export type { AccountUser, Accounts, Role } from "./accounts";
export type {
  AdminChangeResult,
  AdminNotFound,
  CodeResult,
  InviteChangeResult,
  InviteResult,
  JoinResult,
  LogInResult,
  ResetRequestResult,
  ResetResult,
  SendCodeResult,
  SignUpResult,
} from "./results";
export { ACCOUNT_LIMITS } from "./limits";
export type { SlowDown } from "./limits";
export { CODE_SECONDS, CODE_TRIES, COOKIE_PREFIX, SESSION_SECONDS } from "./auth";
export type { AccountMail, AccountMailer, AccountsDeps } from "./auth";
export { memoryCookieJar } from "./cookies";
export type { CookieJar, CookieOptions, RequestContext, StoredCookie } from "./cookies";
