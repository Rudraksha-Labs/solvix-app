import { createRateLimiter, memoryRateLimitStore } from "@/lib/rate-limit";
import { newCorrelationId } from "@/lib/logger";
import {
  createAccounts,
  createFirstAdmin,
  memoryCookieJar,
  type Accounts,
  type RequestContext,
} from "@/modules/accounts";

import type { DemoLogin, DemoLogins, DemoPeople, SeedDeps, StudentKey } from "./deps";

/**
 * The demo's people (ticket 45): the Admin (made like the first Admin, only when no account has
 * the address) and five Students, each signed up and confirmed through Accounts as a real one
 * is, the confirmation code read from the mail port instead of an inbox. An account already
 * there is logged in to and kept as it is.
 */

type DemoStudent = { readonly key: StudentKey; readonly name: string; readonly email: string };

export const DEMO_STUDENTS: readonly DemoStudent[] = [
  { key: "basic", name: "Aarati Shrestha", email: "aarati.shrestha@solvix.local" },
  { key: "plus", name: "Bibek Karki", email: "bibek.karki@solvix.local" },
  { key: "max", name: "Pratiksha Gurung", email: "pratiksha.gurung@solvix.local" },
  { key: "trial", name: "Suman Tamang", email: "suman.tamang@solvix.local" },
  { key: "waiting", name: "Nabin Rai", email: "nabin.rai@solvix.local" },
];

type Mailbox = Map<string, string>;

function accountsFor(deps: SeedDeps, codes: Mailbox): Accounts {
  return createAccounts({
    db: deps.db,
    secret: deps.secret,
    appUrl: deps.appUrl,
    logger: deps.logger,
    limiter: createRateLimiter(memoryRateLimitStore()),
    sendMail: (to, message) => {
      if (message.template === "confirm-code") codes.set(to, message.data.code);
      return Promise.resolve();
    },
  });
}

function browser(): RequestContext {
  return { headers: new Headers(), cookies: memoryCookieJar(), correlationId: newCorrelationId() };
}

type Signing = { readonly accounts: Accounts; readonly codes: Mailbox };

/** Confirms the logged-in Student's email with the code Accounts sent (once more if needed). */
async function confirm(signing: Signing, email: string, context: RequestContext): Promise<void> {
  if (!signing.codes.has(email)) await signing.accounts.sendCodeAgain(email, context);
  const code = signing.codes.get(email);
  if (code === undefined) throw new Error("A demo Student's confirmation code never came.");
  const confirmed = await signing.accounts.confirmEmail({ email, code }, context);
  if (!confirmed.ok) throw new Error("A demo Student could not be confirmed.");
}

/** Logs in (signing up first when there is no such account); the id and whether it is new. */
async function loggedIn(
  signing: Signing,
  login: DemoLogin,
  context: RequestContext,
): Promise<{ readonly id: string; readonly created: boolean }> {
  const credentials = { email: login.email, password: login.password };
  const first = await signing.accounts.logIn(credentials, context);
  if (!first.ok) await signing.accounts.signUp({ ...credentials, name: login.name }, context);
  const answer = first.ok ? first : await signing.accounts.logIn(credentials, context);
  const user = answer.ok ? await signing.accounts.currentUser(context) : null;
  if (user === null) throw new Error("A demo account exists with another password.");
  if (!user.confirmed) await confirm(signing, login.email, context);
  return { id: user.id, created: !first.ok };
}

/** One demo account's id, logged out again so no session is left behind. */
async function accountId(signing: Signing, login: DemoLogin) {
  const context = browser();
  const found = await loggedIn(signing, login, context);
  await signing.accounts.logOut(context);
  return found;
}

async function demoStudents(signing: Signing, password: string) {
  const students = new Map<StudentKey, string>();
  let created = 0;
  for (const student of DEMO_STUDENTS) {
    const found = await accountId(signing, { ...student, password });
    students.set(student.key, found.id);
    if (found.created) created += 1;
  }
  return { students, created };
}

/** The Admin's id: made like the first Admin when missing, then logged in to as one. */
async function demoAdmin(deps: SeedDeps, accounts: Accounts, admin: DemoLogin): Promise<string> {
  await createFirstAdmin({ db: deps.db, logger: deps.logger }, admin);
  const context = browser();
  const answer = await accounts.logIn({ email: admin.email, password: admin.password }, context);
  const user = answer.ok ? await accounts.currentUser(context) : null;
  if (user?.role !== "admin") throw new Error("The demo Admin cannot log in with its password.");
  await accounts.logOut(context);
  return user.id;
}

/** The Admin and the five Students, made when missing; their ids. */
export async function demoPeople(deps: SeedDeps, logins: DemoLogins): Promise<DemoPeople> {
  const codes: Mailbox = new Map();
  const signing = { accounts: accountsFor(deps, codes), codes };
  const adminId = await demoAdmin(deps, signing.accounts, logins.admin);
  const { students, created } = await demoStudents(signing, logins.studentPassword);
  deps.logger.info("seed: people ready", { studentsCreated: created, students: students.size });
  return { adminId, adminName: logins.admin.name, students };
}
