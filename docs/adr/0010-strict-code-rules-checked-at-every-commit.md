# Strict code rules, checked at every commit

Status: accepted, 2026-12-02

Solvix is built by one person with AI agents writing most of the code. Code written that way drifts: long functions, loose types, input trusted without checking. So the rules are not left to good intentions. A machine checks them on every commit, before the code can enter the history, and CI checks them again. No rule may be switched off in a file or a line.

## The rules

- **Strictly typed.** TypeScript in its strictest mode (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`). No `any`, no `as` casts except `as const`, no `!` non-null assertions, no `@ts-ignore` or `@ts-expect-error`. Exported functions declare their return types.
- **Every entry point is validated.** Whatever comes from outside the code is parsed with a Zod schema before it is used, the way Pydantic does in Python: every server action, route handler, form, search parameter, address parameter, cookie, uploaded file, environment variable, job payload, imported Test, and every answer from the AI Provider. Unknown fields are refused. Entry points are written only through the shared helpers that take a schema, so one cannot be added without one.
- **Small functions.**
  - At most 40 lines in a function (blank lines and comments not counted).
  - At most 2 loops in a function (`for`, `for…of`, `for…in`, `while`, `do…while`, counted with nested ones).
  - At most 5 parameters, and at most 5 local variables declared in one function. More than that means the function should be split or take one typed object.
  - Cyclomatic complexity at most 10, nesting at most 3 levels, callbacks nested at most 3 deep, files at most 300 lines.
  - Test files are exempt from the length rules only (a `describe` block may be long).
- **Test first.** Every behaviour starts as a failing test (Vitest; Playwright for journeys). A coverage gate fails the check when coverage of the domain modules falls below 90% of lines and branches.
- **Safe by default.** Security lint rules, no secrets in code (scanned at every commit), no `console` (the logger, which hides sensitive fields), no raw SQL strings (Drizzle's parameterised queries), module boundaries enforced (no module reads another's tables).

## Where they are checked

- **At every commit** (Husky pre-commit, not at push): prettier and eslint with no warnings on the changed files, the type check of the whole project, the tests related to the changed files, and the secret scan. The commit message must follow Conventional Commits with no AI credit line.
- **In CI** on every pull request: all of the above on the whole project, every test with the coverage gate, the production build, a dependency audit and the Docker image build.

## Consequences

- Some code is written in more, smaller pieces than an agent would choose by itself; that is the point.
- A rule that turns out to be wrong for a real case is changed here, for everyone, by a new decision; it is never disabled in one place.
