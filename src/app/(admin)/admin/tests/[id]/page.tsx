import { ArrowLeft, CircleCheck, CircleDashed, Info, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ModuleChip } from "@/components/brand/module-chip";
import { getDatabase } from "@/lib/db";
import { dateWords } from "@/lib/time";
import { testForAdmin, type AdminTest } from "@/modules/question-bank";

import { requireAdmin } from "../../../../_server/admin";
import { AdminPageHead } from "../../_components/admin-page";
import { AddFile } from "../_parts/add-file";
import styles from "../_parts/bank.module.css";
import { StatePill } from "../_parts/state-pill";
import { actionTest } from "../_parts/action-test";
import { TestActions } from "../_parts/test-actions";
import { TestContent } from "../_parts/test-content";
import {
  KIND_WORDS,
  laterReleaseLine,
  MODULE_WORDS,
  problemsHead,
  problemsLine,
  STATE_MEANING,
  takenWords,
} from "../_parts/words";

export const metadata: Metadata = { title: "A Test" };

function Facts({ test }: Readonly<{ test: AdminTest }>): ReactNode {
  const facts: readonly (readonly [string, ReactNode])[] = [
    [
      "Module",
      <span key="m" className={styles["fact"]}>
        <ModuleChip module={test.module} />
        {MODULE_WORDS[test.module]}
      </span>,
    ],
    ["Test Kind", KIND_WORDS[test.kind]],
    [
      "State",
      <span key="s" className={styles["fact"]}>
        <StatePill state={test.state} />
        {STATE_MEANING[test.state]}
      </span>,
    ],
    ["Times taken", takenWords(test.timesTaken)],
    ["Size", test.size],
    ["Length", `${String(test.minutes)} minutes`],
    ["Question Types", test.questionTypes.length === 0 ? "None" : test.questionTypes.join(", ")],
    ["Version", String(test.version)],
    ["Imported", dateWords(test.createdAt)],
  ];
  return (
    <section className={styles["card"]} aria-labelledby="ts-facts">
      <h2 id="ts-facts">About this Test</h2>
      <dl className={styles["dl"]}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Why({ test }: Readonly<{ test: AdminTest }>): ReactNode {
  if (test.problems.length === 0)
    return (
      <p className={styles["note"]}>
        <CircleCheck aria-hidden="true" strokeWidth={2.2} />
        <span>
          {test.state === "published" ? "Published." : "Nothing is missing: it can be published."}
        </span>
      </p>
    );
  return (
    <div className={styles["why"]}>
      <TriangleAlert aria-hidden="true" strokeWidth={2.2} />
      <div>
        <b>{problemsHead(test.state)}</b>
        <p>{problemsLine(test.state)}</p>
        <ul className={styles["plain"]}>
          {test.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Files({ test }: Readonly<{ test: AdminTest }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="ts-files">
      <h2 id="ts-files">Pictures and recordings</h2>
      {test.files.length === 0 ? (
        <p className={styles["hint"]}>This Test names no pictures or recordings.</p>
      ) : (
        <ul className={styles["files"]}>
          {test.files.map((file) => (
            <li key={file.name}>
              <span className={styles["fileHead"]}>
                <b>{file.name}</b>
                <span className={styles["state"]} data-kind={file.present ? "published" : "draft"}>
                  {file.present ? (
                    <CircleCheck aria-hidden="true" />
                  ) : (
                    <CircleDashed aria-hidden="true" />
                  )}
                  {file.present ? "Added" : "Missing"}
                </span>
              </span>
              {file.present ? null : <AddFile testId={test.id} name={file.name} kind={file.kind} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * One Test (stories 209, 213 and 226 to 231): what it is, its state and how often it was taken,
 * why it cannot be published yet (including a later Release), its actions (Publish or Hide, Copy,
 * Download, Delete), its files with a way to add each missing one, and its content with the
 * accepted answers. Editing and Preview come with ticket 29.
 */
export default async function TestPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>): Promise<ReactNode> {
  await requireAdmin();
  const test = await testForAdmin(getDatabase(), (await params).id);
  if (test === null) notFound();
  return (
    <div className={styles["page"]}>
      <div>
        <Link className={styles["back"]} href="/admin/tests">
          <ArrowLeft aria-hidden="true" strokeWidth={2.2} />
          Question Bank
        </Link>
        <AdminPageHead
          title={test.title}
          line={`${MODULE_WORDS[test.module]} · ${KIND_WORDS[test.kind]}`}
          action={<TestActions test={actionTest(test)} where="page" />}
        />
      </div>
      <Why test={test} />
      {test.laterRelease.length === 0 ? null : (
        <p className={styles["note"]}>
          <Info aria-hidden="true" strokeWidth={2.2} />
          <span>{laterReleaseLine(test.laterRelease)}</span>
        </p>
      )}
      <div className={styles["grid"]}>
        <Facts test={test} />
        <Files test={test} />
      </div>
      <TestContent test={test.content} />
    </div>
  );
}
