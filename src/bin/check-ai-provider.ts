// Checks a real AI Provider by hand (ticket 30; TRD, Testing: real providers). Never run in CI:
// it calls the provider and may cost money. It asks one small sample checklist twice and shows
// whether the same answer got the same checklist answers and bands; then a weak answer, which
// must get a lower band on every Criterion (owner, 10 December 2026). Run it after switching the
// provider, model or key: it passes only when all three hold.
//
//   pnpm ai:check                                   the provider in use: the server's
//                                                   environment's (PROVIDER, API_KEY, MODEL in
//                                                   .env), else the one saved in Settings
//   pnpm ai:check google gemini-2.0-flash-001 < key.txt   any provider; its key read from stdin
//
// In the stack: `docker compose exec app node dist/check-ai-provider.cjs`. The key is never
// printed or logged.
import { readFileSync } from "node:fs";

import { z } from "zod";

import { connectDatabase } from "@/lib/db";
import { getEnv, serverAiProvider } from "@/lib/env";
import { AI_PROVIDERS, modelProblem } from "@/lib/forms/ai-provider";
import { createLogger, startupErrorFields, type Logger } from "@/lib/logger";
import { sealingKey } from "@/lib/security";
import {
  askChecklist,
  askThrough,
  checkTwice,
  languageModelFor,
  problemWords,
  SAMPLE_CHECKLIST,
  WEAK_SAMPLE,
  weakIsLower,
  type AskOutcome,
  type ChecklistRequest,
  type CheckResult,
} from "@/modules/marking";

const argsSchema = z.union([z.tuple([]), z.tuple([z.enum(AI_PROVIDERS), z.string().max(100)])]);

type Ask = (request: ChecklistRequest) => Promise<AskOutcome>;

const BUSY_WAIT_MS = 65_000;
const BUSY_TRIES = 6;

/** Asks again after a minute while the provider is busy, as the worker does. */
function patient(ask: Ask): Ask {
  return async (request) => {
    for (let tried = 1; ; tried += 1) {
      const outcome = await ask(request);
      if (outcome.ok || outcome.problem.kind !== "busy" || tried === BUSY_TRIES) return outcome;
      await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS));
    }
  };
}

/** The sample twice, then the weak answer, which must be given lower bands. */
async function checkAll(impatient: Ask): Promise<Checked> {
  const ask = patient(impatient);
  const result = await checkTwice(() => ask(SAMPLE_CHECKLIST));
  if (!result.ok) return { result, weak: null };
  const weak = await ask(WEAK_SAMPLE);
  return { result, weak: weak.ok ? weak.reply.overall.map((part) => part.band) : null };
}

type Checked = { readonly result: CheckResult; readonly weak: readonly number[] | null };

/** The provider in use (the environment's, else Settings'), through the Marking port. */
async function checkInUse(): Promise<Checked> {
  const env = getEnv();
  const connection = connectDatabase(env.DATABASE_URL, 1);
  const deps = {
    connect: languageModelFor,
    sealingKey: sealingKey(env.SETTINGS_ENCRYPTION_KEY),
    fromServer: serverAiProvider(env),
  };
  try {
    return await checkAll((request) => askChecklist(connection.db, request, deps));
  } finally {
    await connection.close();
  }
}

/** A named provider and model, with the key on the first line of stdin. */
async function checkNamed(
  provider: (typeof AI_PROVIDERS)[number],
  model: string,
): Promise<Checked> {
  const problem = modelProblem(provider, model);
  if (problem !== null) throw new Error(problem);
  const apiKey = (readFileSync(0, "utf8").split("\n")[0] ?? "").trim();
  if (apiKey.length === 0) throw new Error("Give the API key on stdin.");
  const config = { provider, model, apiKey };
  return checkAll((request) =>
    askThrough(config, request, { connect: languageModelFor, sealingKey: null }),
  );
}

function report({ result, weak }: Checked, logger: Logger): void {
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
  const lower = weak !== null && weakIsLower(result.bands, weak);
  logger.info(lower ? "the weak answer was marked lower" : "the weak answer was NOT marked lower", {
    sample: result.bands.join(" "),
    weak: weak === null ? "no answer" : weak.join(" "),
  });
  if (!result.same || !lower) process.exitCode = 1;
}

async function main(): Promise<void> {
  const logger = createLogger({ source: "worker", level: "info" });
  const args = argsSchema.parse(process.argv.slice(2));
  const checked = args.length === 0 ? await checkInUse() : await checkNamed(args[0], args[1]);
  report(checked, logger);
}

main().catch((error: unknown) => {
  createLogger({ source: "worker", level: "error" }).error(
    "the check did not run: give no arguments, or a provider and a pinned model with the key on stdin",
    startupErrorFields(error),
  );
  process.exit(1);
});
