// The worker process (ADR 0008): the same image as the application, started with
// `node dist/worker.cjs`. It runs the background jobs from the queue in PostgreSQL.
import { connectDatabase, type Database } from "@/lib/db";
import { getEnv, serverAiProvider, type Env } from "@/lib/env";
import { sealingKey } from "@/lib/security";
import {
  HEARTBEAT_CRON,
  heartbeatJob,
  type Queue,
  scheduleJob,
  sendJob,
  startQueue,
  workOn,
} from "@/lib/jobs";
import { createLogger, type Logger, newCorrelationId, startupErrorFields } from "@/lib/logger";
import {
  activeAdminEmails,
  allStudentIds,
  emailChoicesFrom,
  newTestsRecipients,
  studentsByIds,
} from "@/modules/accounts";
import { OVERDUE_ATTEMPTS_CRON, overdueAttemptsJob } from "@/modules/attempts";
import { tierNames } from "@/modules/entitlements";
import { fileStorage, UNATTACHED_FILES_CRON, unattachedFilesJob } from "@/modules/files";
import { sendMail, sendMailJob, smtpTransport, type SmtpConfig } from "@/modules/mail";
import {
  languageModelFor,
  MARK_WRITING,
  MARKING_SAMPLE_CRON,
  MARKING_SAMPLE_TIME_ZONE,
  markingSampleJob,
  markWritingJob,
  queueMarking,
  standInConnect,
  type MailReady,
} from "@/modules/marking";
import {
  ALLOWANCE_RESTARTED_CRON,
  ALLOWANCE_RESTARTED_TIME_ZONE,
  allowanceRestartedJob,
} from "@/modules/notifications";
import {
  PREMIUM_ENDINGS_CRON,
  PREMIUM_ENDINGS_TIME_ZONE,
  premiumEndingsJob,
  TRIALS_ENDED_CRON,
  TRIALS_ENDED_TIME_ZONE,
  trialsEndedJob,
} from "@/modules/premium";
import { latestModuleBands } from "@/modules/results";
import {
  keptPicture,
  newTestsMailJob,
  RECORDING_CHECKS_CRON,
  RECORDING_CHECKS_TIME_ZONE,
  recordingChecksJob,
  videoCheck,
} from "@/modules/question-bank";

/** Run the heartbeat every minute, and once now so the health address sees the worker at once. */
async function startHeartbeat(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const heartbeat = heartbeatJob({ db, now: () => new Date() });
  await workOn(queue, heartbeat, logger);
  await scheduleJob(queue, { job: heartbeat, cron: HEARTBEAT_CRON, data: {} }, newCorrelationId());
  await sendJob(queue, heartbeat, {}, newCorrelationId());
}

function smtpConfig(env: Env): SmtpConfig {
  const addresses = { from: env.MAIL_FROM, replyTo: env.MAIL_REPLY_TO };
  const server = { host: env.SMTP_HOST, port: env.SMTP_PORT, ...addresses };
  if (env.SMTP_USER === undefined || env.SMTP_PASSWORD === undefined) return server;
  return { ...server, user: env.SMTP_USER, password: env.SMTP_PASSWORD };
}

/** Send the emails queued by the application, through SMTP (the mail catcher locally). */
async function startMail(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const env = getEnv();
  const transport = smtpTransport(smtpConfig(env));
  await workOn(
    queue,
    sendMailJob({ db, transport, appUrl: env.APP_URL, now: () => new Date() }),
    logger,
  );
}

/** After a Test's first publishing, queue the new Tests email to each Student who wants it. */
async function startNewTestsMail(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const mail = { db, queue, choices: emailChoicesFrom(db), now: () => new Date() };
  const job = newTestsMailJob({
    recipients: () => newTestsRecipients(db),
    sendMail: (request, correlationId) => sendMail(mail, request, correlationId),
  });
  await workOn(queue, job, logger);
}

/** On the first day of each month, Nepal time, tell every Student their allowance started again. */
async function startAllowanceRestarted(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const job = allowanceRestartedJob({
    db,
    now: () => new Date(),
    studentIds: () => allStudentIds(db),
  });
  await workOn(queue, job, logger);
  const schedule = {
    job,
    cron: ALLOWANCE_RESTARTED_CRON,
    data: {},
    tz: ALLOWANCE_RESTARTED_TIME_ZONE,
  };
  await scheduleJob(queue, schedule, newCorrelationId());
}

/** Every day just after midnight, Nepal time, tell each Student whose Trial has run out (ticket 15). */
async function startTrialsEnded(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const job = trialsEndedJob({ db, now: () => new Date(), tierNames: () => tierNames(db) });
  await workOn(queue, job, logger);
  const schedule = { job, cron: TRIALS_ENDED_CRON, data: {}, tz: TRIALS_ENDED_TIME_ZONE };
  await scheduleJob(queue, schedule, newCorrelationId());
}

/**
 * Every hour, Nepal time, email and notify each Student whose Premium Period ends in three days,
 * and email each one whose Premium Period has ended, once each (ticket 39).
 */
async function startPremiumEndings(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const mail = { db, queue, choices: emailChoicesFrom(db), now: () => new Date() };
  const job = premiumEndingsJob({
    db,
    now: () => new Date(),
    tierNames: () => tierNames(db),
    studentEmail: async (studentId) => (await studentsByIds(db, [studentId]))[0]?.email ?? null,
    sendMail: (request, correlationId) => sendMail(mail, request, correlationId),
  });
  await workOn(queue, job, logger);
  const schedule = { job, cron: PREMIUM_ENDINGS_CRON, data: {}, tz: PREMIUM_ENDINGS_TIME_ZONE };
  await scheduleJob(queue, schedule, newCorrelationId());
}

/** Every hour, remove the uploads that were never attached to anything within a day (ticket 16). */
async function startUnattachedFiles(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const job = unattachedFilesJob({ db, storage: fileStorage(), now: () => new Date() });
  await workOn(queue, job, logger);
  await scheduleJob(queue, { job, cron: UNATTACHED_FILES_CRON, data: {} }, newCorrelationId());
}

/**
 * Every morning, Nepal time, check every published Listening Test's recordings and email the
 * Admins about any that cannot be played (ticket 26).
 */
async function startRecordingChecks(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const mail = { db, queue, choices: emailChoicesFrom(db), now: () => new Date() };
  const job = recordingChecksJob({
    db,
    storage: fileStorage(),
    checkVideo: videoCheck(),
    now: () => new Date(),
    adminEmails: () => activeAdminEmails(db),
    sendMail: (request, correlationId) => sendMail(mail, request, correlationId),
  });
  await workOn(queue, job, logger);
  const schedule = { job, cron: RECORDING_CHECKS_CRON, data: {}, tz: RECORDING_CHECKS_TIME_ZONE };
  await scheduleJob(queue, schedule, newCorrelationId());
}

/** The "Marking ready" email, to the Student's own address (Accounts), through the Mail module. */
function mailReady(queue: Queue, db: Database): MailReady {
  const mail = { db, queue, choices: emailChoicesFrom(db), now: () => new Date() };
  return async ({ studentId, attemptId }, correlationId) => {
    const [student] = await studentsByIds(db, [studentId]);
    if (student === undefined) return;
    const message = { template: "marking-ready", data: { attemptId } } as const;
    await sendMail(mail, { to: student.email, studentId, message }, correlationId);
  };
}

/**
 * Mark each Writing task queued after a submit (tickets 31 and 32; ADR 0006 and 0008): the
 * provider in Settings, or the local stand-in when AI_STAND_IN is on (this machine only), with the
 * task's picture when it has one, paced
 * and retried; twice, a third time when needed, compared with the Student's latest Reading and
 * Listening bands (Results).
 */
async function startMarking(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const env = getEnv();
  const connect = env.AI_STAND_IN === "on" ? standInConnect : languageModelFor;
  const storage = fileStorage();
  const job = markWritingJob({
    db,
    provider: {
      connect,
      sealingKey: sealingKey(env.SETTINGS_ENCRYPTION_KEY),
      fromServer: serverAiProvider(env),
    },
    now: () => new Date(),
    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    mailReady: mailReady(queue, db),
    otherBands: (studentId) => latestModuleBands(db, studentId),
    picture: (input) => keptPicture(db, storage, input),
    markAgain: async (markingIds, correlationId) => {
      for (const markingId of markingIds)
        await sendJob(queue, MARK_WRITING, { markingId }, correlationId);
    },
    markLater: async (later, seconds, correlationId) => {
      await sendJob(queue, MARK_WRITING, later, correlationId, seconds);
    },
  });
  await workOn(queue, job, logger);
}

/** Every morning, Nepal time, draw a random sample of recent Markings for Admins (ticket 32). */
async function startMarkingSample(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const job = markingSampleJob({ db, now: () => new Date() });
  await workOn(queue, job, logger);
  const schedule = { job, cron: MARKING_SAMPLE_CRON, data: {}, tz: MARKING_SAMPLE_TIME_ZONE };
  await scheduleJob(queue, schedule, newCorrelationId());
}

/**
 * Every minute, submit every Attempt past its deadline, open page or not (ticket 19, ADR 0004),
 * then queue the Marking of each one that needs it (ticket 31), as after the Student's Submit.
 */
async function startOverdueAttempts(queue: Queue, db: Database, logger: Logger): Promise<void> {
  const afterSubmit = async (
    submitted: readonly { readonly attemptId: string; readonly studentId: string }[],
    correlationId: string,
  ): Promise<void> => {
    const deps = { db, queue: () => Promise.resolve(queue) };
    for (const ask of submitted)
      await queueMarking(deps, { ...ask, at: new Date() }, correlationId);
  };
  const job = overdueAttemptsJob({ db, now: () => new Date(), afterSubmit });
  await workOn(queue, job, logger);
  await scheduleJob(queue, { job, cron: OVERDUE_ATTEMPTS_CRON, data: {} }, newCorrelationId());
}

async function main(): Promise<void> {
  const env = getEnv();
  const logger = createLogger({ source: "worker", level: env.LOG_LEVEL });
  const connection = connectDatabase(env.DATABASE_URL);
  const queue = await startQueue({ databaseUrl: env.DATABASE_URL, logger });
  await startHeartbeat(queue, connection.db, logger);
  await startMail(queue, connection.db, logger);
  await startNewTestsMail(queue, connection.db, logger);
  await startAllowanceRestarted(queue, connection.db, logger);
  await startTrialsEnded(queue, connection.db, logger);
  await startPremiumEndings(queue, connection.db, logger);
  await startUnattachedFiles(queue, connection.db, logger);
  await startMarking(queue, connection.db, logger);
  await startMarkingSample(queue, connection.db, logger);
  await startOverdueAttempts(queue, connection.db, logger);
  await startRecordingChecks(queue, connection.db, logger);
  logger.info("worker started");
  const stop = (): void => {
    logger.info("worker stopping");
    void queue.stop({ graceful: true }).then(connection.close);
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

main().catch((error: unknown) => {
  createLogger({ source: "worker", level: "error" }).error(
    "worker could not start",
    startupErrorFields(error),
  );
  process.exit(1);
});
