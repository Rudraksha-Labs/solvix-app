// The lint rules of ADR 0010 (strict code rules, checked at every commit). No rule may be switched
// off in a file or a line: disabling comments are refused (eslint-comments/no-use) and inline
// configuration is ignored with a warning, which fails `--max-warnings=0`. A rule that is wrong
// for a real case is changed here, for everyone, by a new decision.
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import security from "eslint-plugin-security";
import tseslint from "typescript-eslint";

import solvix from "./eslint-rules/index.mjs";

const LIMITS = {
  linesPerFunction: 40,
  loopsPerFunction: 2,
  params: 5,
  variablesPerFunction: 5,
  complexity: 10,
  depth: 3,
  nestedCallbacks: 3,
  linesPerFile: 300,
};

const TEST_FILES = ["**/*.test.ts", "**/*.test.tsx", "tests/e2e/**/*.ts"];
const CONFIG_FILES = ["*.config.{ts,mts,mjs}", "scripts/**", "eslint-rules/**"];

/** Every rule of eslint-plugin-security, as an error rather than its default warning. */
const securityAsErrors = Object.fromEntries(
  Object.keys(security.configs.recommended.rules).map((rule) => [rule, "error"]),
);

/** Syntax that bypasses validation or parameterised SQL. */
const RESTRICTED_SYNTAX = [
  {
    selector:
      "CallExpression[callee.object.name='z'][callee.property.name=/^(object|looseObject)$/]",
    message: "Use z.strictObject: unknown fields are refused at every entry point (ADR 0010).",
  },
  {
    selector: "CallExpression[callee.property.name=/^(passthrough|loose|nonstrict)$/]",
    message: "Unknown fields are refused at every entry point (ADR 0010).",
  },
  {
    selector: "MemberExpression[object.name='sql'][property.name='raw']",
    message: "No raw SQL strings: use Drizzle's query builder or the sql`` template (ADR 0010).",
  },
  {
    selector: "MemberExpression[object.name='process'][property.name='env']",
    message: "Read settings through getEnv() from @/lib/env, which checks them with Zod.",
  },
];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  comments.recommended,
  {
    plugins: { security, solvix },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" },
    rules: {
      ...securityAsErrors,
      // Off by decision (README, "The rules"): it flags every `object[key]`, typed or not, and
      // would push code into workarounds. Outside input reaches no lookup unchecked: every entry
      // point is parsed by a strict Zod schema first, and safe-errors build objects from Maps.
      "security/detect-object-injection": "off",
      "@eslint-community/eslint-comments/no-use": ["error", { allow: [] }],
      "no-console": "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-var": "error",
      "prefer-const": "error",
      eqeqeq: ["error", "always"],
      "react/no-danger": "error",
      "max-lines-per-function": [
        "error",
        { max: LIMITS.linesPerFunction, skipBlankLines: true, skipComments: true },
      ],
      "max-lines": [
        "error",
        { max: LIMITS.linesPerFile, skipBlankLines: false, skipComments: false },
      ],
      "max-params": ["error", LIMITS.params],
      complexity: ["error", LIMITS.complexity],
      "max-depth": ["error", LIMITS.depth],
      "max-nested-callbacks": ["error", LIMITS.nestedCallbacks],
      "solvix/max-loops-per-function": ["error", { max: LIMITS.loopsPerFunction }],
      "solvix/max-variables-per-function": ["error", { max: LIMITS.variablesPerFunction }],
      "solvix/entry-points": "error",
      "solvix/module-boundaries": "error",
      "solvix/tier-rules": "error",
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.mts"],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-ignore": true, "ts-expect-error": true, "ts-nocheck": true, "ts-check": false },
      ],
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "@typescript-eslint/consistent-type-definitions": "off",
      "no-restricted-syntax": ["error", ...RESTRICTED_SYNTAX],
    },
  },
  {
    // Where settings are read and checked: the one place process.env is allowed.
    files: ["src/lib/env/**", "src/instrumentation.ts", ...CONFIG_FILES, "tests/**"],
    ignores: ["tests/lint-fixtures/**"],
    rules: { "no-restricted-syntax": ["error", ...RESTRICTED_SYNTAX.slice(0, 3)] },
  },
  {
    // Tools and tests read and write files by path on the developer's machine; no outside input
    // reaches them. Application code (src/) keeps the rule.
    files: [...CONFIG_FILES, "tests/**"],
    rules: { "security/detect-non-literal-fs-filename": "off" },
  },
  {
    // ADR 0003 (ticket 14): where reading the Tier rules is the job. Everything else asks the
    // Entitlements module.
    files: [
      "src/modules/settings/**",
      "src/modules/entitlements/**",
      "src/app/(admin)/admin/settings/**",
      ...TEST_FILES,
    ],
    rules: { "solvix/tier-rules": "off" },
  },
  {
    // ADR 0010: test files are exempt from the length rules only (a describe block may be long).
    files: TEST_FILES,
    rules: { "max-lines-per-function": "off", "max-lines": "off" },
  },
  prettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "dist/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    // Files that break each rule on purpose; tests/lint/fixtures.test.ts lints them and expects
    // every one to fail.
    "tests/lint-fixtures/**",
  ]),
]);
