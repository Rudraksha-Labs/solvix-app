import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// ADR 0010: the check fails when coverage of the domain modules (and the shared code they stand
// on) falls below 90% of lines and branches.
const MIN_COVERAGE_PERCENT = 90;
// Database tests create a database each; a busy machine must not turn that into a failure.
const TEST_TIMEOUT_MS = 20_000;

/** Safe values for every variable getEnv() checks; no test reads the developer's own .env. */
const TEST_ENV: Record<string, string> & { NODE_ENV: "test" } = {
  NODE_ENV: "test",
  APP_URL: "http://localhost:3000",
  DATABASE_URL: "postgres://solvix:solvix@localhost:5433/solvix",
  LOG_LEVEL: "error",
  SMTP_HOST: "localhost",
  SMTP_PORT: "1026",
  MAIL_FROM: "no-reply@solvix.local",
  MAIL_REPLY_TO: "support@solvix.local",
  STORAGE_ENDPOINT: "http://localhost:9100",
  STORAGE_BUCKET: "solvix-files",
  STORAGE_REGION: "auto",
  STORAGE_ACCESS_KEY_ID: "solvix-minio",
  STORAGE_SECRET_ACCESS_KEY: "solvix-minio-local-only",
  SESSION_SECRET: "solvix-test-session-secret-not-real-0001",
  // "solvix-test-sealing-key-not-real" in base64: seals the AI Provider's key in tests.
  SETTINGS_ENCRYPTION_KEY: "c29sdml4LXRlc3Qtc2VhbGluZy1rZXktbm90LXJlYWw=",
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    // Server-only modules are tested here too; the real package throws outside the server build.
    alias: {
      "server-only": fileURLToPath(new URL("tests/support/server-only.ts", import.meta.url)),
    },
  },
  test: {
    globals: true,
    env: TEST_ENV,
    testTimeout: TEST_TIMEOUT_MS,
    hookTimeout: TEST_TIMEOUT_MS,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    // PostgreSQL must be running (docker compose up -d postgres); each test file that needs it
    // gets a fresh database of its own (tests/support/database.ts).
    globalSetup: ["tests/support/global-setup.ts"],
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          include: ["src/**/*.test.tsx", "tests/**/*.test.tsx"],
          setupFiles: ["tests/support/dom-setup.ts"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/modules/**", "src/lib/**"],
      exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts"],
      thresholds: {
        lines: MIN_COVERAGE_PERCENT,
        branches: MIN_COVERAGE_PERCENT,
        functions: MIN_COVERAGE_PERCENT,
        statements: MIN_COVERAGE_PERCENT,
      },
    },
  },
});
