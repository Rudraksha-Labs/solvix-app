// ADR 0010: every strict rule is proven by a file that breaks it (tests/lint-fixtures). The lint
// and the type check must refuse each one, with that rule; if a rule is ever switched off or
// weakened, its fixture passes and this test fails.
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import { ESLint } from "eslint";

const ROOT = path.resolve(import.meta.dirname, "../..");
const ESLINT_FIXTURES = path.join(ROOT, "tests/lint-fixtures/eslint");
const TYPE_FIXTURES = path.join(ROOT, "tests/lint-fixtures/types");
const SLOW_MS = 180_000;

const LINT_CASES: readonly (readonly [file: string, rule: string])[] = [
  ["any.ts", "@typescript-eslint/no-explicit-any"],
  ["cast.ts", "@typescript-eslint/consistent-type-assertions"],
  ["non-null.ts", "@typescript-eslint/no-non-null-assertion"],
  ["ts-ignore.ts", "@typescript-eslint/ban-ts-comment"],
  ["ts-expect-error.ts", "@typescript-eslint/ban-ts-comment"],
  ["return-type.ts", "@typescript-eslint/explicit-module-boundary-types"],
  ["long-function.ts", "max-lines-per-function"],
  ["loops.ts", "solvix/max-loops-per-function"],
  ["params.ts", "max-params"],
  ["variables.ts", "solvix/max-variables-per-function"],
  ["complexity.ts", "complexity"],
  ["depth.ts", "max-depth"],
  ["callbacks.ts", "max-nested-callbacks"],
  ["long-file.ts", "max-lines"],
  ["console.ts", "no-console"],
  ["security.ts", "security/detect-non-literal-regexp"],
  ["disable-comment.ts", "@eslint-community/eslint-comments/no-use"],
  ["loose-object.ts", "no-restricted-syntax"],
  ["raw-sql.ts", "no-restricted-syntax"],
  ["process-env.ts", "no-restricted-syntax"],
  ["module-tables.ts", "solvix/module-boundaries"],
  ["tier-rules.ts", "solvix/tier-rules"],
  ["app/api/raw/route.ts", "solvix/entry-points"],
  ["actions/save.ts", "solvix/entry-points"],
];

const TYPE_CASES: readonly (readonly [file: string, code: string, option: string])[] = [
  ["unchecked-index.ts", "TS2322", "noUncheckedIndexedAccess"],
  ["exact-optional.ts", "TS2375", "exactOptionalPropertyTypes"],
  ["implicit-override.ts", "TS4114", "noImplicitOverride"],
  ["implicit-returns.ts", "TS7030", "noImplicitReturns"],
  ["fallthrough.ts", "TS7029", "noFallthroughCasesInSwitch"],
  ["unused-local.ts", "TS6133", "noUnusedLocals"],
  ["unused-parameter.ts", "TS6133", "noUnusedParameters"],
  ["implicit-any.ts", "TS7006", "strict (noImplicitAny)"],
  ["index-signature-access.ts", "TS4111", "noPropertyAccessFromIndexSignature"],
  ["unreachable.ts", "TS7027", "allowUnreachableCode: false"],
];

describe("the lint refuses each fixture with its rule", () => {
  let results: Map<string, ESLint.LintResult>;

  beforeAll(async () => {
    // `ignore: false`: the fixtures are in the config's ignores so the normal lint skips them.
    const eslint = new ESLint({ cwd: ROOT, ignore: false });
    const linted = await eslint.lintFiles([ESLINT_FIXTURES]);
    results = new Map(
      linted.map((result) => [path.relative(ESLINT_FIXTURES, result.filePath), result]),
    );
  }, SLOW_MS);

  it.each(LINT_CASES)("%s breaks %s", (file, rule) => {
    const rules = results.get(file)?.messages.map((message) => message.ruleId);
    expect(rules).toContain(rule);
  });

  it("allows `as const`, the one cast ADR 0010 permits", () => {
    expect(results.get("as-const-allowed.ts")?.messages).toEqual([]);
  });

  it("ignores a disabling comment and still reports the rule it tried to switch off", () => {
    const rules = results.get("disable-comment.ts")?.messages.map((message) => message.ruleId);
    expect(rules).toContain("no-console");
  });
});

describe("the type check refuses each fixture with its option", () => {
  let output: string;

  beforeAll(async () => {
    const tsc = path.join(ROOT, "node_modules/.bin/tsc");
    const run = promisify(execFile)(tsc, ["-p", TYPE_FIXTURES, "--noEmit", "--pretty", "false"], {
      cwd: ROOT,
    });
    output = await run.then(
      (done) => done.stdout,
      (failed: unknown) =>
        failed instanceof Error && "stdout" in failed ? String(failed.stdout) : "",
    );
  }, SLOW_MS);

  it.each(TYPE_CASES)("%s fails with %s (%s)", (file, code) => {
    const errors = output.split("\n").filter((line) => line.includes(`/types/${file}(`));
    expect(errors.join("\n")).toContain(`error ${code}`);
  });
});
