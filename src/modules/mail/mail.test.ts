import { fakeMail, type FakeMail } from "@tests/support/fake-mail";
import { freshTestDatabase } from "@tests/support/database";
import { HOSTILE_STRINGS } from "@tests/support/hostile-input";
import { memoryLogger, type MemoryLogger } from "@tests/support/memory-logger";

import { startQueue, type Queue } from "@/lib/jobs";

import {
  InvalidMailRequest,
  MAIL_MAX_TRIES,
  mailRecord,
  OPTIONAL_EMAILS_OFF,
  parseMailRequest,
  sendMail,
  sendMailJob,
  type EmailChoices,
  type MailRequest,
} from "./index";

const database = freshTestDatabase();
const CORRELATION_ID = "0b6f1f2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";
const STUDENT_ID = "6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f";
const OTHER_STUDENT_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const ADDRESS = "sita@example.com";
const APP_URL = "https://solvix.example";
const NOW = new Date("2026-12-02T10:00:00Z");

let queue: Queue;
let mail: FakeMail;
let memory: MemoryLogger;
const switchedOn = new Set<string>();
const asked: string[] = [];

const choices: EmailChoices = {
  wantsEmail: (studentId, email) => {
    asked.push(`${studentId}:${email}`);
    return Promise.resolve(switchedOn.has(studentId));
  },
};

beforeAll(async () => {
  queue = await startQueue({ databaseUrl: database().url, logger: memoryLogger().logger });
});

afterAll(async () => {
  await queue.stop({ graceful: false, wait: true });
});

beforeEach(() => {
  mail = fakeMail();
  memory = memoryLogger();
  switchedOn.clear();
  asked.length = 0;
});

function send(request: MailRequest): ReturnType<typeof sendMail> {
  return sendMail({ db: database().db, queue, choices, now: () => NOW }, request, CORRELATION_ID);
}

function worker(): ReturnType<typeof sendMailJob> {
  return sendMailJob({
    db: database().db,
    transport: mail.transport,
    appUrl: APP_URL,
    now: () => NOW,
  });
}

/** Take the queued send-mail jobs as the worker would, and run each through the job. */
async function runQueued(times = 1): Promise<void> {
  const jobs = await queue.fetch("send-mail", { batchSize: 50 });
  for (const job of jobs) {
    for (let run = 0; run < times; run += 1) await worker().handle(job.data, memory.logger);
  }
}

async function queued(request: MailRequest): Promise<string> {
  const outcome = await send(request);
  if (outcome.state !== "queued") throw new Error("expected the mail to be queued");
  return outcome.mailId;
}

const TEST_MAIL: MailRequest = { to: ADDRESS, message: { template: "test", data: {} } };

describe("sending a named template through the queue", () => {
  it("records the mail as waiting, with its template, address and tries, never its body", async () => {
    const mailId = await queued(TEST_MAIL);
    expect(await mailRecord(database().db, mailId)).toEqual({
      id: mailId,
      template: "test",
      to: ADDRESS,
      state: "waiting",
      tries: 0,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await runQueued();
  });

  it("is delivered by the worker in the shared layout, with a plain-text version", async () => {
    const mailId = await queued(TEST_MAIL);
    await runQueued();
    expect(mail.sent()).toHaveLength(1);
    const [sent] = mail.sent();
    expect(sent).toMatchObject({ to: ADDRESS, subject: "Solvix test email" });
    expect(sent?.html).toContain("Solvix");
    expect(sent?.html).toContain('name="viewport"');
    expect(sent?.text).toContain("If you can read it, Solvix can send email.");
    expect(sent?.text).not.toMatch(/<[a-z]/i);
    expect(await mailRecord(database().db, mailId)).toMatchObject({ state: "sent", tries: 1 });
  });

  it("carries the correlation id of the request into the job's log lines, never the address", async () => {
    await queued(TEST_MAIL);
    await runQueued();
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({ message: "mail sent", correlation_id: CORRELATION_ID }),
    );
    expect(memory.text()).not.toContain(ADDRESS);
  });

  it("is safe to run twice: a mail already sent is not sent again", async () => {
    const mailId = await queued(TEST_MAIL);
    await runQueued(2);
    expect(mail.sent()).toHaveLength(1);
    expect(await mailRecord(database().db, mailId)).toMatchObject({ state: "sent", tries: 1 });
  });

  it("does nothing for a mail it has no record of", async () => {
    const raw = {
      correlationId: CORRELATION_ID,
      data: { mailId: STUDENT_ID, message: TEST_MAIL.message },
    };
    await worker().handle(raw, memory.logger);
    expect(mail.sent()).toEqual([]);
  });
});

describe("a send that fails", () => {
  it("is queued to be retried with growing waits", async () => {
    await queued(TEST_MAIL);
    const [job] = await queue.fetch("send-mail", { batchSize: 1, includeMetadata: true });
    expect(job).toMatchObject({ retryLimit: MAIL_MAX_TRIES, retryBackoff: true });
    expect(job?.retryDelay).toBeGreaterThan(0);
  });

  it("is retried: the try is counted and the job fails so the queue runs it again", async () => {
    const mailId = await queued(TEST_MAIL);
    mail.failNext(1);
    await expect(runQueued()).rejects.toThrow(
      "The mail could not be sent; it will be tried again.",
    );
    expect(await mailRecord(database().db, mailId)).toMatchObject({ state: "waiting", tries: 1 });
  });

  it(`is recorded as failed after ${String(MAIL_MAX_TRIES)} tries, and not retried again`, async () => {
    const mailId = await queued(TEST_MAIL);
    const [job] = await queue.fetch("send-mail", { batchSize: 1 });
    mail.failNext(MAIL_MAX_TRIES);
    const outcomes: string[] = [];
    for (let run = 0; run < MAIL_MAX_TRIES; run += 1) {
      outcomes.push(
        await worker()
          .handle(job?.data, memory.logger)
          .then(
            () => "done",
            () => "retry",
          ),
      );
    }
    expect(outcomes).toEqual([
      ...Array.from({ length: MAIL_MAX_TRIES - 1 }, () => "retry"),
      "done",
    ]);
    expect(mail.sent()).toEqual([]);
    expect(await mailRecord(database().db, mailId)).toMatchObject({
      state: "failed",
      tries: MAIL_MAX_TRIES,
    });
    expect(memory.lines()).toContainEqual(
      expect.objectContaining({ level: "ERROR", message: "mail recorded as failed", mailId }),
    );
    expect(memory.text()).not.toContain(ADDRESS);
    expect(memory.text()).not.toContain("mailbox");
  });
});

describe("the one email a Student may switch off: new Tests (story 23, decision 112)", () => {
  const NEW_TESTS: MailRequest = {
    to: ADDRESS,
    studentId: STUDENT_ID,
    message: { template: "new-tests", data: { count: 3 } },
  };

  it("is not sent until the Student turns it on", async () => {
    expect(await send(NEW_TESTS)).toEqual({ state: "not-wanted" });
    expect(asked).toEqual([`${STUDENT_ID}:new-tests`]);
    expect(await queue.fetch("send-mail", { batchSize: 50 })).toEqual([]);
  });

  it("is sent once the Student has turned it on, with a way to the Tests", async () => {
    switchedOn.add(STUDENT_ID);
    await queued(NEW_TESTS);
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("New Tests on Solvix");
    expect(sent?.text).toContain("3 new Tests are ready to take on Solvix.");
    expect(sent?.text).toContain(`${APP_URL}/tests`);
    expect(sent?.text).toContain("switch it off in Settings");
  });

  it("is never sent to an address with no Student to ask", async () => {
    switchedOn.add(STUDENT_ID);
    expect(await send({ to: ADDRESS, message: NEW_TESTS.message })).toEqual({
      state: "not-wanted",
    });
  });

  it("asks about the Student it is for, not another", async () => {
    switchedOn.add(OTHER_STUDENT_ID);
    expect(await send(NEW_TESTS)).toEqual({ state: "not-wanted" });
  });

  it("says one Test in the singular", async () => {
    switchedOn.add(STUDENT_ID);
    await queued({ ...NEW_TESTS, message: { template: "new-tests", data: { count: 1 } } });
    await runQueued();
    expect(mail.sent()[0]?.text).toContain("1 new Test is ready to take on Solvix.");
  });

  it("is off for everyone until Accounts keeps the choice (its default)", async () => {
    const outcome = await sendMail(
      { db: database().db, queue, choices: OPTIONAL_EMAILS_OFF, now: () => NOW },
      NEW_TESTS,
      CORRELATION_ID,
    );
    expect(outcome).toEqual({ state: "not-wanted" });
  });

  it("is the only one asked about: every other email is always sent", async () => {
    await queued({ ...TEST_MAIL, studentId: STUDENT_ID });
    expect(asked).toEqual([]);
    await runQueued();
  });
});

describe("the emails of signing up (ticket 06)", () => {
  it("sends the 6-digit confirmation code, valid for 30 minutes", async () => {
    await queued({ to: ADDRESS, message: { template: "confirm-code", data: { code: "042917" } } });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("Your Solvix code: 042917");
    expect(sent?.text).toContain("042917");
    expect(sent?.text).toContain("30 minutes");
    expect(sent?.html).toContain("042917");
    expect(memory.text()).not.toContain("042917");
  });

  it("tells the owner of an address that it already has an account, with a way to log in", async () => {
    await queued({ to: ADDRESS, message: { template: "already-registered", data: {} } });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("You already have a Solvix account");
    expect(sent?.text).toContain("already has a Solvix account");
    expect(sent?.text).toContain(`${APP_URL}/login`);
  });

  it.each(["12345", "1234567", "12a456", " 123456", "<b>1</b>"])(
    "refuses a code that is not 6 digits: %j",
    (code) => {
      for (const template of ["confirm-code", "reset-code", "admin-invite"]) {
        const raw = { to: ADDRESS, message: { template, data: { code } } };
        expect(() => parseMailRequest(raw)).toThrow(InvalidMailRequest);
      }
    },
  );
});

describe("the email of a forgotten password (ticket 07)", () => {
  it("sends the 6-digit reset code, valid for 30 minutes, and says what to do if it was not you", async () => {
    await queued({ to: ADDRESS, message: { template: "reset-code", data: { code: "305118" } } });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("Your Solvix password reset code: 305118");
    expect(sent?.text).toContain("305118");
    expect(sent?.text).toContain("30 minutes");
    expect(sent?.text).toContain("did not ask");
    expect(sent?.html).toContain("305118");
    expect(memory.text()).not.toContain("305118");
  });
});

describe("the email inviting an Admin (ticket 08)", () => {
  it("sends the one-time code, says it works for 48 hours, and links to the page to join", async () => {
    await queued({ to: ADDRESS, message: { template: "admin-invite", data: { code: "730041" } } });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("Your Solvix Admin invite code: 730041");
    expect(sent?.text).toContain("730041");
    expect(sent?.text).toContain("48 hours");
    expect(sent?.text).toContain("choose your own password");
    expect(sent?.text).toContain(`${APP_URL}/join-admin`);
    expect(memory.text()).not.toContain("730041");
  });
});

describe("the email that a Marking is ready (ticket 31; story 132)", () => {
  const attemptId = "6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f";

  it("says the Writing Result is ready, that a band is an estimate, and links to the Result", async () => {
    await queued({ to: ADDRESS, message: { template: "marking-ready", data: { attemptId } } });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("Your Writing Result is ready");
    expect(sent?.text).toContain("estimate, not an official IELTS score");
    expect(sent?.text).toContain(`${APP_URL}/results/${attemptId}`);
    expect(sent?.text).toContain("You get this email because you have a Solvix account.");
  });

  it("is always sent, even with every optional email off", async () => {
    const outcome = await sendMail(
      { db: database().db, queue, choices: OPTIONAL_EMAILS_OFF, now: () => NOW },
      {
        to: ADDRESS,
        studentId: STUDENT_ID,
        message: { template: "marking-ready", data: { attemptId } },
      },
      CORRELATION_ID,
    );
    expect(outcome).toMatchObject({ state: "queued" });
    // Sent now, so the next test's queue holds only its own email.
    await runQueued();
    expect(mail.sent().map((sent) => sent.subject)).toEqual(["Your Writing Result is ready"]);
  });

  it("refuses an Attempt id that is not an id", () => {
    const raw: unknown = {
      to: ADDRESS,
      message: { template: "marking-ready", data: { attemptId: "../admin" } },
    };
    expect(() => parseMailRequest(raw)).toThrow(InvalidMailRequest);
  });
});

describe("the email to Admins that a Premium Request arrived (ticket 37; story 208)", () => {
  it("says the kind, the Tier and the amount, and links to Premium Requests", async () => {
    await queued({
      to: ADDRESS,
      message: {
        template: "premium-request",
        data: { kind: "upgrade", tier: "Max", amount: 1000 },
      },
    });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("New Premium Request: Max");
    expect(sent?.text).toContain("an upgrade for Max for Rs 1,000");
    expect(sent?.text).toContain(`${APP_URL}/admin/requests`);
    expect(sent?.text).toContain("You get this email because you are an Admin of Solvix.");
  });

  it("leaves the amount out while no price is set", async () => {
    await queued({
      to: ADDRESS,
      message: { template: "premium-request", data: { kind: "new", tier: "Plus", amount: null } },
    });
    await runQueued();
    expect(mail.sent()[0]?.text).toContain("a new Premium Request for Plus, with a proof");
  });

  it.each([
    { kind: "gift", tier: "Plus", amount: 1 },
    { kind: "new", tier: "<b>Plus</b>", amount: 1 },
    { kind: "new", tier: "Plus", amount: -1 },
    { kind: "new", tier: "Plus", amount: 1, proof: "x" },
  ])("refuses data that is not a request's: %o", (data) => {
    const raw: unknown = { to: ADDRESS, message: { template: "premium-request", data } };
    expect(() => parseMailRequest(raw)).toThrow(InvalidMailRequest);
  });
});

describe("the email to a Student that their Premium Request was decided (ticket 38; story 158)", () => {
  it("says the Tier and when the Premium Period ends, and links to the Tests", async () => {
    await queued({
      to: ADDRESS,
      studentId: STUDENT_ID,
      message: {
        template: "premium-decided",
        data: { decision: "approved", tier: "Max", endsOn: "5 Jan 2027" },
      },
    });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("Your Premium Request was approved");
    expect(sent?.text).toContain("You are on Max until 5 Jan 2027.");
    expect(sent?.text).toContain(`${APP_URL}/tests`);
    expect(sent?.text).toContain("You get this email because you have a Solvix account.");
  });

  it("says a refusal without its reason, and links to the request page to read why", async () => {
    await queued({
      to: ADDRESS,
      studentId: STUDENT_ID,
      message: { template: "premium-decided", data: { decision: "rejected", tier: "Plus" } },
    });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("Your Premium Request was not approved");
    expect(sent?.text).toContain("Your request for Plus was not approved.");
    expect(sent?.text).toContain(`${APP_URL}/tiers/request`);
  });

  it.each([
    { decision: "maybe", tier: "Plus" },
    { decision: "approved", tier: "Plus" },
    { decision: "approved", tier: "<b>Plus</b>", endsOn: "5 Jan 2027" },
    { decision: "rejected", tier: "Plus", reason: "The amount is wrong" },
  ])("refuses data that is not a decision's: %o", (data) => {
    const raw: unknown = { to: ADDRESS, message: { template: "premium-decided", data } };
    expect(() => parseMailRequest(raw)).toThrow(InvalidMailRequest);
  });
});

describe("the emails that a Premium Period is ending and has ended (ticket 39; story 163)", () => {
  it("three days before, says the Tier and the end date, always sent, and links to Renew", async () => {
    await queued({
      to: ADDRESS,
      studentId: STUDENT_ID,
      message: {
        template: "premium-ending",
        data: { tier: "Max", endsOn: "13 Dec 2026", freeTier: "Basic" },
      },
    });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("Your Max Premium Period ends on 13 Dec 2026");
    expect(sent?.text).toContain("You are on Max until 13 Dec 2026.");
    expect(sent?.text).toContain("After that you are on Basic, and every Result you earned stays");
    expect(sent?.text).toContain(`${APP_URL}/tiers`);
    expect(sent?.text).toContain("You get this email because you have a Solvix account.");
    expect(asked).toEqual([]);
  });

  it("once ended, says the Student is on the free Tier and keeps every Result", async () => {
    await queued({
      to: ADDRESS,
      studentId: STUDENT_ID,
      message: { template: "premium-ended", data: { tier: "Plus", freeTier: "Basic" } },
    });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("Your Plus Premium Period has ended");
    expect(sent?.text).toContain("You are on Basic now.");
    expect(sent?.text).toContain("Every Result you earned stays exactly as it was.");
    expect(sent?.text).toContain(`${APP_URL}/tiers`);
    expect(asked).toEqual([]);
  });

  it.each([
    { template: "premium-ending", data: { tier: "Max", endsOn: "13 Dec 2026" } },
    {
      template: "premium-ending",
      data: { tier: "<b>Max</b>", endsOn: "13 Dec 2026", freeTier: "Basic" },
    },
    {
      template: "premium-ending",
      data: { tier: "Max", endsOn: "<script>", freeTier: "Basic" },
    },
    { template: "premium-ended", data: { tier: "Plus" } },
    { template: "premium-ended", data: { tier: "Plus", freeTier: "Basic", note: "x" } },
    { template: "premium-ended", data: { tier: 2, freeTier: "Basic" } },
  ])("refuses data that is not an ending's: %o", (message) => {
    const raw: unknown = { to: ADDRESS, message };
    expect(() => parseMailRequest(raw)).toThrow(InvalidMailRequest);
  });
});

describe("the email that a Listening recording cannot be played (ticket 26)", () => {
  const tests = [
    {
      title: "<b>Academic</b> Listening 5",
      problems: ["Part 3: the YouTube video is private or removed"],
    },
    {
      title: "Joining the library",
      problems: ["Part 1: the audio file is no longer in storage: add it again"],
    },
  ];

  it("names each Test and what is wrong, as plain text, and links to the Question Bank", async () => {
    await queued({ to: ADDRESS, message: { template: "recordings-broken", data: { tests } } });
    await runQueued();
    const [sent] = mail.sent();
    expect(sent?.subject).toBe("2 Listening Tests have a recording that cannot be played");
    expect(sent?.text).toContain(
      "<b>Academic</b> Listening 5: Part 3: the YouTube video is private or removed",
    );
    expect(sent?.text).toContain(
      "Joining the library: Part 1: the audio file is no longer in storage",
    );
    expect(sent?.text).toContain(`${APP_URL}/admin/tests?module=listening`);
    expect(sent?.html).not.toContain("<b>Academic</b>");
    expect(sent?.html).toContain("&lt;b&gt;Academic&lt;/b&gt;");
    expect(memory.text()).not.toContain("Academic");
  });

  it("says one Test in the singular", async () => {
    await queued({
      to: ADDRESS,
      message: { template: "recordings-broken", data: { tests: tests.slice(0, 1) } },
    });
    await runQueued();
    expect(mail.sent()[0]?.subject).toBe("A Listening Test has a recording that cannot be played");
  });

  it.each([
    ["no Tests", { tests: [] }],
    ["an over-long title", { tests: [{ title: "a".repeat(201), problems: ["x"] }] }],
    ["no problems", { tests: [{ title: "a", problems: [] }] }],
    [
      "an unknown field",
      { tests: [{ title: "a", problems: ["x"], link: "https://evil.example" }] },
    ],
  ])("refuses %s", (_case, data) => {
    const raw: unknown = { to: ADDRESS, message: { template: "recordings-broken", data } };
    expect(() => parseMailRequest(raw)).toThrow(InvalidMailRequest);
  });
});

describe("a request that is not well formed is refused, and nothing is recorded", () => {
  const typed: [string, MailRequest][] = [
    ["an address that is not one", { ...TEST_MAIL, to: "not-an-address" }],
    ["a header in the address", { ...TEST_MAIL, to: `${ADDRESS}\r\nBcc: eve@example.com` }],
    ["an over-long address", { ...TEST_MAIL, to: `${"a".repeat(250)}@example.com` }],
    ["a student id that is not one", { ...TEST_MAIL, studentId: "1 OR 1=1" }],
    [
      "a count that is not a whole number",
      {
        to: ADDRESS,
        studentId: STUDENT_ID,
        message: { template: "new-tests", data: { count: 1.5 } },
      },
    ],
    ...HOSTILE_STRINGS.map((hostile): [string, MailRequest] => [
      `the address ${hostile}`,
      { ...TEST_MAIL, to: hostile },
    ]),
  ];

  it.each(typed)("refuses %s, without repeating it", async (_case, request) => {
    const outcome = send(request);
    await expect(outcome).rejects.toThrow(InvalidMailRequest);
    await expect(outcome).rejects.not.toThrow(/example\.com|DROP|script|1=1/);
    expect(await queue.fetch("send-mail", { batchSize: 50 })).toEqual([]);
  });

  it("refuses an unknown field", async () => {
    const request = { ...TEST_MAIL, cc: "eve@example.com" };
    await expect(send(request)).rejects.toThrow(InvalidMailRequest);
  });

  const untyped: [string, unknown][] = [
    ["an unknown template", { to: ADDRESS, message: { template: "promotion", data: {} } }],
    [
      "an unknown field in the data",
      { to: ADDRESS, message: { template: "test", data: { x: 1 } } },
    ],
    ["a missing message", { to: ADDRESS }],
    ["a missing address", { message: TEST_MAIL.message }],
    [
      "a count of the wrong type",
      { to: ADDRESS, message: { template: "new-tests", data: { count: "<script>" } } },
    ],
    ["nothing", null],
  ];

  it.each(untyped)("refuses %s from outside the code", (_case, raw) => {
    expect(() => parseMailRequest(raw)).toThrow(InvalidMailRequest);
  });

  it("accepts a well-formed request from outside the code", () => {
    expect(parseMailRequest(TEST_MAIL)).toEqual(TEST_MAIL);
  });
});
