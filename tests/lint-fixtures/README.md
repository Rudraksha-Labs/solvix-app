# Lint fixtures

Each file here breaks one rule of ADR 0010 on purpose. They are left out of the normal lint and
type check; `tests/lint/fixtures.test.ts` lints and type-checks them and expects every one to fail
with its rule. `eslint/as-const-allowed.ts` is the one file that must pass.
