// Checks a real AI Provider by hand (ticket 30; TRD, Testing: real providers). Never run in CI:
// it calls the provider and may cost money. It asks one small sample checklist twice and shows
// whether the same answer got the same checklist answers.
//
//   pnpm ai:check                                   the provider saved in Settings
//   pnpm ai:check google gemini-2.0-flash-001 < key.txt   any provider; its key read from stdin
//
// In the stack: `docker compose exec app node dist/check-ai-provider.cjs`. The key is never
// printed or logged.
import { readFileSync } from "node:fs";

import { z } from "zod";

import { connectDatabase } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { AI_PROVIDERS, modelProblem } from "@/lib/forms/ai-provider";
import { createLogger, startupErrorFields, type Logger } from "@/lib/logger";
import { sealingKey } from "@/lib/security";
import {
  askChecklist,
  askModel,
  checkTwice,
  languageModelFor,
  problemWords,
  SAMPLE_CHECKLIST,
  type AskOutcome,
  type CheckResult,
} from "@/modules/marking";

const TIMEOUT_MS = 90_000;

const argsSchema = z.union([z.tuple([]), z.tuple([z.enum(AI_PROVIDERS), z.string().max(100)])]);

/** The provider saved in Settings, through the Marking port. */
async function checkSaved(): Promise<CheckResult> {
  const env = getEnv();
  const connection = connectDatabase(env.DATABASE_URL, 1);
  const deps = { connect: languageModelFor, sealingKey: sealingKey(env.SETTINGS_ENCRYPTION_KEY) };
  try {
    return await checkTwice(async (): Promise<AskOutcome> =>
      askChecklist(connection.db, SAMPLE_CHECKLIST, deps),
    );
  } finally {
    await connection.close();
  }
}

/** A named provider and model, with the key on the first line of stdin. */
async function checkNamed(
  provider: (typeof AI_PROVIDERS)[number],
  model: string,
): Promise<CheckResult> {
  const problem = modelProblem(provider, model);
  if (problem !== null) throw new Error(problem);
  const apiKey = (readFileSync(0, "utf8").split("\n")[0] ?? "").trim();
  if (apiKey.length === 0) throw new Error("Give the API key on stdin.");
  const chosen = languageModelFor({ provider, model, apiKey });
  return checkTwice(() =>
    askModel(chosen, SAMPLE_CHECKLIST, { timeoutMs: TIMEOUT_MS, now: Date.now }),
  );
}

function report(result: CheckResult, logger: Logger): void {
  if (!result.ok) {
    logger.error("the provider did not answer", { problem: problemWords(result.problem, "given") });
    process.exitCode = 1;
    return;
  }
  result.lines.forEach((line) => {
    logger.info("checklist question", { id: line.id, first: line.first, second: line.second });
  });
  logger.info(result.same ? "the same answers twice" : "the answers differed", {
    same: result.same,
  });
  if (!result.same) process.exitCode = 1;
}

async function main(): Promise<void> {
  const logger = createLogger({ source: "worker", level: "info" });
  const args = argsSchema.parse(process.argv.slice(2));
  const result = args.length === 0 ? await checkSaved() : await checkNamed(args[0], args[1]);
  report(result, logger);
}

main().catch((error: unknown) => {
  createLogger({ source: "worker", level: "error" }).error(
    "the check did not run: give no arguments, or a provider and a pinned model with the key on stdin",
    startupErrorFields(error),
  );
  process.exit(1);
});
