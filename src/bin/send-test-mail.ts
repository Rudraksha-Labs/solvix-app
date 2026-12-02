// Queues the test email for a developer: `pnpm mail:test you@example.com` on this machine, or
// `docker compose exec worker node dist/send-test-mail.cjs you@example.com` in the stack. The
// worker sends it; locally it arrives in the mail catcher at http://localhost:8026.
import { connectDatabase } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { startQueue } from "@/lib/jobs";
import { createLogger, type Logger, newCorrelationId, startupErrorFields } from "@/lib/logger";
import { type MailRequest, OPTIONAL_EMAILS_OFF, parseMailRequest, sendMail } from "@/modules/mail";

async function queueTestMail(request: MailRequest, logger: Logger): Promise<void> {
  const { DATABASE_URL } = getEnv();
  const connection = connectDatabase(DATABASE_URL, 1);
  const queue = await startQueue({ databaseUrl: DATABASE_URL, logger });
  const correlationId = newCorrelationId();
  const outcome = await sendMail(
    { db: connection.db, queue, choices: OPTIONAL_EMAILS_OFF, now: () => new Date() },
    request,
    correlationId,
  );
  logger
    .withCorrelationId(correlationId)
    .info("test email queued", { mailId: outcome.state === "queued" ? outcome.mailId : null });
  await queue.stop({ graceful: true, wait: true });
  await connection.close();
}

async function main(): Promise<void> {
  const logger = createLogger({ source: "worker", level: getEnv().LOG_LEVEL });
  const request = parseMailRequest({
    to: process.argv[2],
    message: { template: "test", data: {} },
  });
  await queueTestMail(request, logger);
}

main().catch((error: unknown) => {
  createLogger({ source: "worker", level: "error" }).error(
    "test email not queued: give one email address",
    startupErrorFields(error),
  );
  process.exit(1);
});
