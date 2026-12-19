# solvix-app

Solvix, a mock IELTS platform: one Next.js application (pages, server actions, route handlers)
with its own PostgreSQL database and a job worker started from the same image (ADR 0001, ADR
0008). The product documents, the ADRs and the tickets live in the workspace around this
repository (`../docs`, `../work`).

## Run it

You need Docker. Nothing else.

```sh
docker compose up --build
```

That starts PostgreSQL, runs the migrations, then starts the application, the worker, a mail
catcher and a local S3-compatible store. It uses the safe local values in `sample.env`; nothing
needs copying. To change a value, put it in a `.env` file beside it (never committed).

| What                                                    | Where                                                           |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| The application                                         | http://localhost:3000 (admin area: http://localhost:3000/admin) |
| Health: application, database, worker's last run        | http://localhost:3000/api/health                                |
| Emails sent (Mailpit)                                   | http://localhost:8026                                           |
| File store console (MinIO, stands in for Cloudflare R2) | http://localhost:9101                                           |
| PostgreSQL                                              | `localhost:5433`, user, password and database `solvix`          |

`docker compose down` stops it; `docker compose down -v` also deletes the local data.

To see that mail works, queue the test email; the worker sends it and it appears in Mailpit:

```sh
docker compose exec worker node dist/send-test-mail.cjs you@example.com
```

### Working on the code

You need Node 22 (Node 20.19 or later also works on your machine; the image pins Node 22) and
pnpm 10 (`corepack enable`).

```sh
pnpm install                          # also installs the git hooks
docker compose up -d postgres mailpit minio
cp sample.env.local .env.local        # once
pnpm db:migrate
pnpm dev                              # http://localhost:3000
pnpm worker                           # the job worker, in another terminal
pnpm mail:test you@example.com        # queue the test email; see it at http://localhost:8026
pnpm seed                             # once: a believable demo (below)
```

`pnpm seed` fills the local database with a demo, through the same modules the pages use: the
first Admin from `.env.local`; five Students who log in with `SEED_STUDENT_PASSWORD`
(`aarati.shrestha@solvix.local` on Basic with a Test taken twice and three support tickets,
`bibek.karki@` on Plus, `pratiksha.gurung@` on Max with a Writing Marking the worker flags,
`suman.tamang@` on the Trial and `nabin.rai@` waiting for a Consultancy Link); a Consultancy;
and Express and Module Tests of Reading, Listening and Writing written for Solvix
(`docs/demo-tests`, packed by `pnpm demo-tests` after a change). It refuses a site that is not
on this machine, and a second run keeps the demo as it is. For a clean demo, start from an empty
database (`docker compose down -v`).

After changing a `tables.ts`, run `pnpm db:generate` to write the migration into `drizzle/`.

## Test and check

PostgreSQL and MinIO must be running for the tests (`docker compose up -d postgres minio`): each
test file makes a fresh database of its own and drops it afterwards, and the file store's tests
make a bucket of their own and remove it afterwards.

| Command         | What it does                                                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm check`    | Format check, lint (no warnings allowed) and type check: what CI runs                                                                                        |
| `pnpm test`     | Every Vitest test with the coverage gate (90% of lines and branches)                                                                                         |
| `pnpm test:e2e` | Playwright journeys at 1440 and 390 px against the running stack (`docker compose up -d --build --wait` first; `pnpm exec playwright install chromium` once) |
| `pnpm build`    | The production build, and the worker and migrate bundles in `dist/`                                                                                          |
| `pnpm start`    | Runs that build as the image does                                                                                                                            |
| `pnpm secrets`  | The secret scan over the whole repository                                                                                                                    |
| `pnpm format`   | Rewrites files in the house style                                                                                                                            |

### At every commit

Husky runs the checks when you commit (not when you push; there is no pre-push hook):

- **pre-commit:** on the staged files, prettier, eslint with no warnings, the tests related to
  them (`vitest related`) and the secret scan (secretlint); then the type check of the whole
  project.
- **commit-msg:** Conventional Commits (`type(scope): summary`, small letter, no full stop, at
  most 72 characters) and no line crediting an AI as co-author
  (`scripts/check-commit-message.mjs`). The same holds for pull-request descriptions: no
  `Co-Authored-By:` and no "Generated with" line naming an AI agent or tool.

Never bypass them (`--no-verify` is not allowed). In GitHub, one workflow for each job:

| Workflow                                               | When                                                       | What                                                                                                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `checks.yml`                                           | every push to any branch but `main` (once for each commit) | all of the above again on the whole project, every test with coverage, the build, `pnpm audit` (about 4 minutes)                     |
| `journeys.yml`                                         | a pull request that is ready for review (not a draft)      | the browser journeys against the whole stack, in three parts at once (about 10 minutes)                                              |
| `pr-title.yml`                                         | every pull request                                         | the title follows the commit rules                                                                                                   |
| `release.yml`                                          | every merge into `main`                                    | skips the checks when the same code passed them on its pull request, builds the image (`image.yml`) and deploys it (about 5 minutes) |
| `deploy.yml`                                           | by hand                                                    | deploy a chosen commit, go back, see what is live                                                                                    |
| `settings.yml`, `database-password.yml`                | by hand, with the owner's approval                         | production settings                                                                                                                  |
| `backup.yml`, `nightly-backup.yml`, `clean-images.yml` | by hand and on a schedule                                  | backups, and old images removed                                                                                                      |

## The rules, and why

When a change touches only words (Markdown files and `docs/`), the tests, the build and the
journeys are skipped, their required checks still pass, and a merge into `main` builds and
deploys nothing (decision 236). Anything else, workflows and scripts included, runs everything.
When one job of `checks.yml` or one part of `journeys.yml` fails, the others are stopped at once
and the run stays red (decision 237).

Solvix is built by one person with AI agents writing most of the code, and code written that way
drifts. So the rules of [ADR 0010](docs/adr/0010-strict-code-rules-checked-at-every-commit.md)
are checked by a machine at every commit, and no rule may be switched off in a file or a line:
disabling comments are refused (`eslint-comments/no-use`) and inline configuration is ignored.
A rule that is wrong for a real case is changed in `eslint.config.mjs`, for everyone, by a new
decision.

Every rule has a file that breaks it in `tests/lint-fixtures/`; `tests/lint/fixtures.test.ts`
lints and type-checks them and fails if any of them passes.

| Rule                                                                                                                                                                                                                                                                  | How it is checked                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strictest TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `noPropertyAccessFromIndexSignature`, no unreachable code) | `tsconfig.json`                                                                                                                                     |
| No `any`, no casts except `as const`, no `!`, no `@ts-ignore` or `@ts-expect-error`                                                                                                                                                                                   | typescript-eslint `strict-type-checked` and options                                                                                                 |
| Exported functions declare their return types                                                                                                                                                                                                                         | `explicit-module-boundary-types`                                                                                                                    |
| At most 40 lines (blank lines and comments not counted), 5 parameters, complexity 10, nesting 3, callbacks nested 3; files at most 300 lines                                                                                                                          | eslint core rules                                                                                                                                   |
| At most 2 loops in a function (`for`, `for…of`, `for…in`, `while`, `do…while`, nested ones counted)                                                                                                                                                                   | local rule `solvix/max-loops-per-function`                                                                                                          |
| At most 5 local variables in a function (every name bound by `const`, `let` or `var` in its own body, destructured names each counted; parameters and nested functions' variables not)                                                                                | local rule `solvix/max-variables-per-function`                                                                                                      |
| No `console` (use the logger)                                                                                                                                                                                                                                         | `no-console`                                                                                                                                        |
| Security rules                                                                                                                                                                                                                                                        | eslint-plugin-security (all as errors), `no-eval`, `react/no-danger`                                                                                |
| Every route handler and server action goes through the helpers                                                                                                                                                                                                        | local rule `solvix/entry-points`                                                                                                                    |
| A module is used only through its `index.ts`; a `tables.ts` only inside its own folder                                                                                                                                                                                | local rule `solvix/module-boundaries`                                                                                                               |
| Unknown fields refused; no raw SQL; settings read only through `getEnv()`                                                                                                                                                                                             | `no-restricted-syntax`: no `z.object`/`z.looseObject`/`.passthrough()` (use `z.strictObject`), no `sql.raw`, no `process.env` outside `src/lib/env` |
| No secrets in the repository                                                                                                                                                                                                                                          | secretlint, at every commit and in CI                                                                                                               |
| Test first, 90% coverage                                                                                                                                                                                                                                              | Vitest coverage gate on `src/modules/**` and `src/lib/**`                                                                                           |

Test files (`*.test.ts(x)`, `tests/e2e`) are exempt from the length rules only.

Two security rules are scoped by decision, in `eslint.config.mjs`: `security/detect-object-injection`
is off (it flags every `object[key]`, typed or not; outside input reaches code only through
strict Zod schemas), and `security/detect-non-literal-fs-filename` is off for tools and tests
only, which read files by path on the developer's machine.

### Every entry point is validated

Like Pydantic in Python, whatever comes from outside is parsed with a Zod schema before it is
used, through the helpers in `src/lib/entry`. Each takes a `z.strictObject` (unknown fields are
refused, never stored) and answers a refusal with a short, safe error that never repeats what was
sent.

| Entry point                         | Helper                                                                                                                                                                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route handler (`route.ts`)          | `export const GET = defineRoute({ params, query, body }, handler)` from `@/lib/entry/server`: same-origin check on changes, body size limit, one log line with the correlation id, 400/403/413/500 answers                                                                          |
| Upload route (`route.ts`)           | `export const POST = defineUploadRoute({ params, query, maxBodyBytes, contentTypes }, handler)`: for a body that is a file, under `/api/admin/uploads/` (outside the proxy, which would cut a body at 10 MB); same-origin check, the body read as a stream and stopped at its limit |
| Server action (`"use server"` file) | `export const save = defineAction(schema, handler)`                                                                                                                                                                                                                                 |
| Form                                | `const form = defineForm(schema)`: `form.check(values)` in the page, `defineFormAction(form, handler)` on the server, one schema for both                                                                                                                                           |
| Search and address parameters       | `parseSearchParams(schema, await searchParams)`, `parseParams(schema, await params)`                                                                                                                                                                                                |
| Job payload                         | `defineJob({ name, schema, retry?, handler })`, checked when sent and when run; `defineQueueable` for the sending side only                                                                                                                                                         |
| Cookie                              | `readCookie(name, schema)`                                                                                                                                                                                                                                                          |
| Environment                         | `src/lib/env`: parsed at start-up; the application and the worker refuse to start with a missing or wrong value                                                                                                                                                                     |

### Security from the start

- Headers on every response: a Content Security Policy with a fresh nonce per request
  (`src/proxy.ts`; only YouTube's player and the file store are allowed from outside), HSTS,
  `frame-ancestors 'none'` and `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and a
  permissions policy (`next.config.ts`).
- Every change (any method but GET, HEAD and OPTIONS) is refused unless it comes from `APP_URL`'s
  origin, in the proxy and again in the helpers.
- A rate-limit helper (`src/lib/rate-limit`): fixed windows counted in PostgreSQL (or in memory
  for tests), keys hashed so no address or email is stored. Every kind of try is limited by
  network address and by account with `checkTries(limiter, limit, { address, account })`, where
  `limit` names its two windows; Accounts' limits are in `src/modules/accounts/limits.ts`. The
  address is `clientAddress(headers)` (`src/lib/security/address.ts`): Cloudflare's
  `cf-connecting-ip`, which is trusted because the app is reached only through the tunnel.
- Cookies are always secure, HTTP-only and same-site (`src/lib/security/cookies.ts`).
- The logger (`src/lib/logger`) writes the standard JSON line (`level, timestamp, source,
thread, thread_id, correlation_id, message`) and hides passwords, codes, tokens, keys,
  answers, proofs, names, emails and bodies wherever they appear; errors are logged by name and
  stack frames, never their message.
- Dependencies are pinned in `pnpm-lock.yaml` and audited in CI.

### Accounts

Signing up, confirming the email with a 6-digit code, logging in and logging out go through the
Accounts module (`src/modules/accounts`), built on Better Auth with its sessions signed by
`SESSION_SECRET` (at least 32 characters). Better Auth is only called from the server
(`auth.api`); none of its HTTP addresses are mounted, so `/api/auth/*` does not exist. Session
cookies are HTTP-only, secure, same-site and last 30 days. Codes are stored hashed, used once and
valid 30 minutes. Sign-up never logs anyone in, so an address already registered looks the same
on screen; its owner gets an email instead. The proxy sends a visitor without a session cookie to
`/login?next=…`, and the `(student)` layout checks the session itself. Before a test starts,
Attempts calls `mayStartTests(user)`: an unconfirmed email is asked to confirm first. The sign-up,
confirm and log-in pages are always light (`data-always-light`), whatever theme was chosen.

### Admins

The migrate step creates the first Admin from `FIRST_ADMIN_NAME`, `FIRST_ADMIN_EMAIL` and
`FIRST_ADMIN_PASSWORD` when no account has that email; it never changes an existing account and
never stops a deploy (a problem is logged without the values). Locally that is
`admin@solvix.local` with `local-admin-password` (sample.env). An Admin logs in on `/login` and
lands on `/admin`. Every admin address answers "not found" to a Student and to a visitor: the
`(admin)` layout and every admin page call `requireAdmin()`, and every admin server action is
written with `defineAdminAction`. Other Admins are invited on `/admin/admins` with a one-time
6-digit code (48 hours, 5 tries) and join on `/join-admin`, choosing their own name and password.
Every Admin change is written to the Admin action record (`src/lib/admin-actions`), in the same
transaction as the change.

### Mail

Every email goes through the Mail module (`src/modules/mail`): `sendMail(deps, { to, studentId?,
message: { template, data } }, correlationId)` records the mail as waiting and queues the
`send-mail` job; the worker renders the named template in the one shared layout (HTML and plain
text) and sends it through SMTP (`SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`, and `SMTP_USER` with
`SMTP_PASSWORD` when the server needs a login). Every email's Reply-To is `MAIL_REPLY_TO`, Support's
mailbox, and it ends with where to get help (decision 226). A failed send is tried again with growing waits,
five tries in all, then recorded as failed. The mail record keeps the template, address, state and
tries, never the body. "New Tests" is the only email a Student may switch off; Mail asks
`EmailChoices` before sending it, and it is off until the Student turns it on. Tests use the fake
mail port in `tests/support/fake-mail.ts`; no test sends real mail. A new email is a new template
in `src/modules/mail/templates.ts`.

## Layout

```
src/
  app/              pages and route handlers: (student) and (admin)/admin route groups, api/health
  modules/          the domain modules of the TRD, each used only through its index.ts
  lib/              shared code: entry (validation helpers), env, logger, security, rate-limit,
                    db, jobs (pg-boss), worker-heartbeat, health
  bin/              the worker, migrate and send-test-mail processes (bundled into dist/)
  proxy.ts          correlation id, origin check and Content Security Policy for every request
eslint-rules/       the local lint rules, tested in tests/lint
tests/              lint fixtures and their tests, the commit-message test, e2e journeys, support
drizzle/            migrations
```

One image (`Dockerfile`: multi-stage, standalone output, pinned Node 22, non-root, with a health
check) runs as the application (`node server.js`), the worker (`node dist/worker.cjs`) or the
migrate step (`node dist/migrate.cjs`), and carries `dist/send-test-mail.cjs`.

## Branches and releases

The repository is `Rudraksha-Labs/solvix-app` (public, so GitHub can protect its branches; no
secret is ever in it: production values live in GitHub's `production-settings`).

- **`dev`** is the default branch, where finished work is gathered. Nobody pushes to it
  directly, the owner included (decision 235). Every change is made on its own branch from
  `dev`, then a pull request into `dev`:

  ```sh
  git switch -c feat/short-name origin/dev   # or fix/…, docs/…, ci/…
  # commit, then:
  git push -u origin feat/short-name
  gh pr create --base dev                    # mark it ready: the journeys run then
  ```

  The pull request needs `commit-messages`, `checks`, `journeys` and `pr-title` to pass and the
  branch up to date with `dev`. No deletion, no force push.

- **`main`** is protected: it changes only through a pull request from `dev`, merged with
  **Create a merge commit**, after `commit-messages`, `checks`, `journeys` and `pr-title` pass.
  Nobody can bypass this, the owner included. No direct push, no force push, no deletion.
- **Every merge into `main` deploys** (`release.yml`).
- **No syncing back.** `main` does not require branches to be up to date, and only ever receives
  `dev`, so `main` is never merged back into `dev`. The next release pull request may say "This
  branch is out-of-date with the base branch": that is only a notice. Never press "Update
  branch" there.
- **A release:**
  1. Open a pull request `dev` → `main` whose title follows Conventional Commits
     (`feat: release vX.Y.Z, …`, at most 72 characters) and whose body is the release notes.
     Draft a GitHub Release `vX.Y.Z` targeting `main` with the same notes.
  2. Wait for every check (about 10 minutes). Claude never merges: it tells the owner when the
     pull request is ready.
  3. The owner merges it with a merge commit. `release.yml` deploys it (about 5 minutes).
  4. Check the site, then publish the draft release.
