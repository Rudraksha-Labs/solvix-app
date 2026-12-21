import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Every address Solvix answers, and who may use it (ticket 44; spec, Security). The pages, the
 * route handlers and the server actions are read from disk, and tests/security/every-address.test.ts
 * fails when one is added without a line here, so nothing new can arrive unchecked.
 *
 * - anyone: open to visitors (sign-up, log-in, the theme, the health address).
 * - student: a logged-in Student only; a visitor and an Admin are refused.
 * - admin: an Admin only; a visitor and a Student get "not found".
 * - owner: the Student it belongs to and an Admin; a visitor and another Student get "not found".
 */
export type Who = "anyone" | "student" | "admin" | "owner";

/** Pages, by address (route groups left out). */
export const PAGES: Readonly<Record<string, Who>> = {
  "/": "student",
  "/admin": "admin",
  "/admin/admins": "admin",
  "/admin/consultancies": "admin",
  "/admin/consultancies/[id]": "admin",
  "/admin/links": "admin",
  "/admin/marking": "admin",
  "/admin/requests": "admin",
  "/admin/settings": "admin",
  "/admin/students": "admin",
  "/admin/students/[id]": "admin",
  "/admin/students/[id]/results/[attemptId]": "admin",
  "/admin/support": "admin",
  "/admin/tests": "admin",
  "/admin/tests/[id]": "admin",
  "/admin/tests/[id]/edit": "admin",
  "/admin/tests/[id]/preview": "admin",
  "/admin/tests/format": "admin",
  "/admin/tests/import": "admin",
  "/admin/tests/new": "admin",
  "/attempts/[attemptId]": "student",
  "/confirm-email": "anyone",
  "/forgot-password": "anyone",
  "/join-admin": "anyone",
  "/login": "anyone",
  "/notifications": "student",
  "/progress": "student",
  "/results": "student",
  "/results/[attemptId]": "student",
  "/settings/[[...section]]": "student",
  "/signup": "anyone",
  "/tests": "student",
  "/tests/[testId]": "student",
  "/tickets": "student",
  "/tickets/[number]": "student",
  "/tiers": "student",
  "/tiers/request": "student",
};

/** Route handlers, as "METHOD address". */
export const ROUTES: Readonly<Record<string, Who>> = {
  "GET /api/admin/test-format/[name]": "admin",
  "GET /api/admin/tests/[id]/download": "admin",
  "POST /api/admin/uploads/payment-pictures": "admin",
  "POST /api/admin/uploads/tests": "admin",
  "POST /api/admin/uploads/tests/[id]/files": "admin",
  "POST /api/admin/uploads/tests/[id]/form-files": "admin",
  "GET /api/health": "anyone",
  "GET /api/premium-requests/[id]/proof": "owner",
  "GET /api/support-tickets/[number]/screenshot": "owner",
  "POST /api/uploads/proofs": "student",
  "POST /api/uploads/screenshots": "student",
};

/** Server actions, as "file under src/app#export". */
export const ACTIONS: Readonly<Record<string, Who>> = {
  "(admin)/admin/admins/actions.ts#cancelInvite": "admin",
  "(admin)/admin/admins/actions.ts#deactivateAdmin": "admin",
  "(admin)/admin/admins/actions.ts#inviteAdmin": "admin",
  "(admin)/admin/admins/actions.ts#reactivateAdmin": "admin",
  "(admin)/admin/admins/actions.ts#sendInviteAgain": "admin",
  "(admin)/admin/consultancies/actions.ts#addConsultancyAction": "admin",
  "(admin)/admin/consultancies/actions.ts#editConsultancyAction": "admin",
  "(admin)/admin/consultancies/actions.ts#studentsCsvAction": "admin",
  "(admin)/admin/consultancies/actions.ts#switchCodeAction": "admin",
  "(admin)/admin/links/actions.ts#approveLinkAction": "admin",
  "(admin)/admin/links/actions.ts#rejectLinkAction": "admin",
  "(admin)/admin/marking/actions.ts#changeBandAction": "admin",
  "(admin)/admin/marking/actions.ts#keepBandAction": "admin",
  "(admin)/admin/marking/actions.ts#runAgainAction": "admin",
  "(admin)/admin/requests/actions.ts#approveRequestAction": "admin",
  "(admin)/admin/requests/actions.ts#rejectRequestAction": "admin",
  "(admin)/admin/settings/actions.ts#saveAiProvider": "admin",
  "(admin)/admin/settings/actions.ts#saveBandTables": "admin",
  "(admin)/admin/settings/actions.ts#savePremium": "admin",
  "(admin)/admin/settings/actions.ts#saveTiers": "admin",
  "(admin)/admin/settings/actions.ts#saveTrial": "admin",
  "(admin)/admin/settings/actions.ts#testAiConnection": "admin",
  "(admin)/admin/students/[id]/actions.ts#changePremiumEndAction": "admin",
  "(admin)/admin/students/[id]/actions.ts#deactivateStudentAction": "admin",
  "(admin)/admin/students/[id]/actions.ts#endPremiumAction": "admin",
  "(admin)/admin/students/[id]/actions.ts#endTrialAction": "admin",
  "(admin)/admin/students/[id]/actions.ts#extraMocksAction": "admin",
  "(admin)/admin/students/[id]/actions.ts#reactivateStudentAction": "admin",
  "(admin)/admin/students/[id]/actions.ts#startTrialAction": "admin",
  "(admin)/admin/students/[id]/actions.ts#turnPremiumOnAction": "admin",
  "(admin)/admin/students/actions.ts#studentsCsvAction": "admin",
  "(admin)/admin/support/actions.ts#markTicketInProgressAction": "admin",
  "(admin)/admin/support/actions.ts#reopenTicketAction": "admin",
  "(admin)/admin/support/actions.ts#replyToTicketAction": "admin",
  "(admin)/admin/support/actions.ts#resolveTicketAction": "admin",
  "(admin)/admin/tests/[id]/preview/actions.ts#previewTestAction": "admin",
  "(admin)/admin/tests/actions.ts#checkRecordingsAction": "admin",
  "(admin)/admin/tests/actions.ts#copyTestAction": "admin",
  "(admin)/admin/tests/actions.ts#deleteTestAction": "admin",
  "(admin)/admin/tests/actions.ts#hideTestAction": "admin",
  "(admin)/admin/tests/actions.ts#publishTestAction": "admin",
  "(admin)/admin/tests/form-actions.ts#changeTimesAction": "admin",
  "(admin)/admin/tests/form-actions.ts#checkLinkAction": "admin",
  "(admin)/admin/tests/form-actions.ts#chooseKindAction": "admin",
  "(admin)/admin/tests/form-actions.ts#createTestAction": "admin",
  "(admin)/admin/tests/form-actions.ts#saveTestWorkAction": "admin",
  "(auth)/actions.ts#confirmEmail": "anyone",
  "(auth)/actions.ts#logIn": "anyone",
  "(auth)/actions.ts#logOut": "anyone",
  "(auth)/actions.ts#sendCodeAgain": "anyone",
  "(auth)/actions.ts#signUp": "anyone",
  "(auth)/admin-join-actions.ts#joinAsAdmin": "anyone",
  "(auth)/reset-actions.ts#askForResetCode": "anyone",
  "(auth)/reset-actions.ts#chooseNewPassword": "anyone",
  "(auth)/reset-actions.ts#clearResetEmail": "anyone",
  "(auth)/reset-actions.ts#sendResetCodeAgain": "anyone",
  "(student)/_banner/actions.ts#requestBannerSeen": "student",
  "(student)/_help/actions.ts#openMyTicket": "student",
  "(student)/_partner-code/actions.ts#partnerCodeAskShown": "student",
  "(student)/_partner-code/actions.ts#sendMyPartnerCode": "student",
  "(student)/_trial/actions.ts#trialEndSeen": "student",
  "(student)/notifications/actions.ts#markAllNotificationsRead": "student",
  "(student)/notifications/actions.ts#openNotification": "student",
  "(student)/settings/actions.ts#changeMyPassword": "student",
  "(student)/settings/actions.ts#logOutMyOtherDevices": "student",
  "(student)/settings/actions.ts#saveMyAnimations": "student",
  "(student)/settings/actions.ts#saveMyEmails": "student",
  "(student)/settings/actions.ts#saveMyGoal": "student",
  "(student)/settings/actions.ts#saveMyName": "student",
  "(student)/tests/[testId]/actions.ts#startTest": "student",
  "(student)/tickets/actions.ts#markMyTicketFixed": "student",
  "(student)/tickets/actions.ts#reopenMyTicket": "student",
  "(student)/tickets/actions.ts#replyToMyTicket": "student",
  "(student)/tiers/actions.ts#cancelMyPremiumRequest": "student",
  "(student)/tiers/actions.ts#sendMyPremiumRequest": "student",
  "(test)/attempts/[attemptId]/actions.ts#cancelMyAttempt": "student",
  "(test)/attempts/[attemptId]/actions.ts#holdMyRecording": "student",
  "(test)/attempts/[attemptId]/actions.ts#releaseMyRecording": "student",
  "(test)/attempts/[attemptId]/actions.ts#reportMyRecording": "student",
  "(test)/attempts/[attemptId]/actions.ts#saveMyAnswers": "student",
  "(test)/attempts/[attemptId]/actions.ts#saveMyWriting": "student",
  "(test)/attempts/[attemptId]/actions.ts#startMyRecording": "student",
  "(test)/attempts/[attemptId]/actions.ts#submitMyAttempt": "student",
  "theme-actions.ts#chooseTheme": "anyone",
};

export const APP_DIR = path.resolve(import.meta.dirname, "../../src/app");

function filesNamed(pattern: RegExp): string[] {
  return readdirSync(APP_DIR, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

/** The address a page or route answers at: its folders, without route groups. */
export function addressOf(file: string): string {
  const folders = path
    .relative(APP_DIR, path.dirname(file))
    .split(path.sep)
    .filter((part) => part !== "" && !part.startsWith("("));
  return `/${folders.join("/")}`;
}

/** Every page on disk, by address, with its file. */
export function pagesOnDisk(): ReadonlyMap<string, string> {
  return new Map(filesNamed(/^page\.tsx$/).map((file) => [addressOf(file), file]));
}

/** Every frame (layout) on disk, with its file. */
export function layoutsOnDisk(): readonly string[] {
  return filesNamed(/^layout\.tsx$/);
}

const EXPORTED_METHOD = /^export const (GET|POST|PUT|PATCH|DELETE) =/gm;

/** Every route handler on disk, as "METHOD address", with its file and method. */
export function routesOnDisk(): ReadonlyMap<string, { file: string; method: string }> {
  return new Map(
    filesNamed(/^route\.ts$/).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(EXPORTED_METHOD)].map((match) => {
        const method = match[1] ?? "";
        return [`${method} ${addressOf(file)}`, { file, method }] as const;
      }),
    ),
  );
}

const EXPORTED_ACTION = /^export const (\w+)\s*=/gm;
const USE_SERVER = /^["']use server["']/;

/** Every server action on disk, as "file#export", with its file and name. */
export function actionsOnDisk(): ReadonlyMap<string, { file: string; name: string }> {
  return new Map(
    filesNamed(/\.tsx?$/)
      .filter((file) => !file.includes(".test.") && USE_SERVER.test(readFileSync(file, "utf8")))
      .flatMap((file) =>
        [...readFileSync(file, "utf8").matchAll(EXPORTED_ACTION)].map((match) => {
          const name = match[1] ?? "";
          return [`${path.relative(APP_DIR, file)}#${name}`, { file, name }] as const;
        }),
      ),
  );
}

/** The entries of a table with one kind of access. */
export function withAccess(table: Readonly<Record<string, Who>>, who: Who): string[] {
  return Object.entries(table)
    .filter(([, access]) => access === who)
    .map(([key]) => key);
}
