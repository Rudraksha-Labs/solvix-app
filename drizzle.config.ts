import { defineConfig } from "drizzle-kit";

/**
 * `pnpm db:generate` writes a migration into drizzle/ from every `tables.ts`. Migrations run with
 * `pnpm db:migrate` locally and in the image's migrate step (node dist/migrate.cjs).
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/**/tables.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env["DATABASE_URL"] ?? "postgres://solvix:solvix@localhost:5433/solvix",
  },
  strict: true,
  verbose: true,
});
