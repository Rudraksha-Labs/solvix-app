import "server-only";

import { cookies, headers } from "next/headers";
import { cache } from "react";

import { getDatabase } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { startQueue, type Queue } from "@/lib/jobs";
import { appLogger, correlationIdFrom } from "@/lib/logger";
import { createRateLimiter, postgresRateLimitStore } from "@/lib/rate-limit";
import {
  createAccounts,
  emailChoicesFrom,
  type AccountMail,
  type AccountUser,
  type Accounts,
  type CookieJar,
  type CookieOptions,
  type RequestContext,
} from "@/modules/accounts";
import { sendMail } from "@/modules/mail";

/**
 * Where the application puts Accounts together (ADR 0001): the database, the secret, the site's
 * address, the log and the mail queue, and the browser's cookies through Next.js. Pages and
 * server actions use these; the rules are in the module.
 */

let queue: Promise<Queue> | undefined;

/** The application's one connection to the job queue, started on first use (ticket 05's note). */
export function appQueue(): Promise<Queue> {
  queue ??= startQueue({ databaseUrl: getEnv().DATABASE_URL, logger: appLogger() });
  return queue;
}

async function queueMail(to: string, message: AccountMail, correlationId: string): Promise<void> {
  const deps = {
    db: getDatabase(),
    queue: await appQueue(),
    choices: emailChoicesFrom(getDatabase()),
    now: () => new Date(),
  };
  await sendMail(deps, { to, message }, correlationId);
}

let shared: Accounts | undefined;

export function accounts(): Accounts {
  const env = getEnv();
  shared ??= createAccounts({
    db: getDatabase(),
    secret: env.SESSION_SECRET,
    appUrl: env.APP_URL,
    logger: appLogger(),
    sendMail: queueMail,
    limiter: createRateLimiter(postgresRateLimitStore(getDatabase())),
  });
  return shared;
}

type CookieStore = Awaited<ReturnType<typeof cookies>>;
type NextCookieOptions = Exclude<Parameters<CookieStore["set"]>[2], undefined>;

/** Next.js's options for a cookie: secure, HTTP-only and same-site unless Better Auth says more. */
function nextOptions(options: CookieOptions): NextCookieOptions {
  return {
    httpOnly: options.httpOnly ?? true,
    secure: options.secure ?? true,
    sameSite: options.sameSite ?? "lax",
    path: options.path ?? "/",
    ...(options.maxAge === undefined ? {} : { maxAge: options.maxAge }),
    ...(options.expires === undefined ? {} : { expires: options.expires }),
  };
}

function nextJar(store: CookieStore): CookieJar {
  return {
    all: () => store.getAll().map(({ name, value }) => ({ name, value, options: {} })),
    set: (name, value, options) => {
      store.set(name, value, nextOptions(options));
    },
  };
}

/** This request as Accounts sees it: its headers, its cookies and its correlation id. */
export async function browserContext(correlationId?: string): Promise<RequestContext> {
  const [incoming, store] = await Promise.all([headers(), cookies()]);
  return {
    headers: new Headers(incoming),
    cookies: nextJar(store),
    correlationId: correlationId ?? correlationIdFrom(incoming),
  };
}

/** Who is making this request, read once per request. */
export const currentUser = cache(async (): Promise<AccountUser | null> =>
  accounts().currentUser(await browserContext()),
);
