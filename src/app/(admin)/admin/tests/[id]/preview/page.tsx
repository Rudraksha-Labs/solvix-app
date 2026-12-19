import { ArrowLeft, Info, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { chooseTheme } from "@/app/theme-actions";
import { ButtonLink } from "@/components/form/button";
import { getDatabase, type Executor } from "@/lib/db";
import { checkWork } from "@/lib/test-form";
import { sheetFor, type TestSheet } from "@/modules/attempts";
import { tierNames } from "@/modules/entitlements";
import { fileStorage } from "@/modules/files";
import {
  pictureAddresses,
  recordingAddresses,
  testForAdmin,
  testWorkFor,
  type AdminTest,
  type RecordingAddress,
  type TestWork,
} from "@/modules/question-bank";

import { requireAdmin } from "../../../../../_server/admin";
import { AdminPageHead } from "../../../_components/admin-page";
import bank from "../../_parts/bank.module.css";
import { KIND_WORDS, laterReleaseLine, MODULE_WORDS } from "../../_parts/words";
import { previewTestAction } from "./actions";
import { PreviewFrame, PreviewSign, type PreviewTest } from "./_parts/preview-frame";
import { formAddress, PREVIEW } from "./_parts/words";

export const metadata: Metadata = { title: "Preview a Test" };

/** Each audio file's name with its address, from the Listening parts' recordings. */
function recordingsByName(
  test: AdminTest,
  addresses: readonly RecordingAddress[],
): (readonly [string, string])[] {
  return addresses.flatMap(({ part, url }) => {
    const name = test.recordings.find((item) => item.part === part)?.ref;
    return name === undefined ? [] : [[name, url] as const];
  });
}

/** The Test's files by name, each at a short-lived address. */
async function addressesOf(db: Executor, test: AdminTest): Promise<Map<string, string>> {
  const at = new Date();
  const [recordings, pictures] = await Promise.all([
    recordingAddresses(db, fileStorage(), { parts: test.recordings, at }),
    // Every picture: a Writing Task's, and a Reading or Listening diagram or map's. Only Writing's
    // were fetched once, so a Listening diagram showed "did not load" in the Preview.
    pictureAddresses(db, fileStorage(), { testId: test.id, at }),
  ]);
  return new Map([
    ...pictures.map((picture) => [picture.name, picture.url] as const),
    ...recordingsByName(test, recordings),
  ]);
}

/** The Student's sheet of the newest version; null when this Release cannot show it. */
async function sheetOf(db: Executor, test: AdminTest): Promise<TestSheet | null> {
  if (test.laterRelease.length > 0) return null;
  const byName = await addressesOf(db, test);
  return sheetFor(test.content, (name) => (name === undefined ? null : (byName.get(name) ?? null)));
}

/** Whether the form holds changes not complete yet, so the preview is of the last whole version. */
function unfinished(work: TestWork): boolean {
  return work.work !== null && !checkWork(work.work, new Set(work.present)).complete;
}

function Frame({
  testId,
  line,
  children,
}: Readonly<{ testId: string; line: string; children: ReactNode }>) {
  return (
    <div className={bank["page"]}>
      <div>
        <Link className={bank["back"]} href={formAddress(testId)}>
          <ArrowLeft aria-hidden="true" strokeWidth={2.2} />
          {PREVIEW.toForm}
        </Link>
        <AdminPageHead title={PREVIEW.title} line={line} action={<PreviewSign />} />
      </div>
      {children}
    </div>
  );
}

function CannotPreview({
  head,
  line,
  items,
}: Readonly<{ head: string; line: string; items: readonly string[] }>) {
  return (
    <div className={bank["why"]} role="status">
      <TriangleAlert aria-hidden="true" strokeWidth={2.2} />
      <div>
        <b>{head}</b>
        <p>{line}</p>
        {items.length === 0 ? null : (
          <ul className={bank["plain"]}>
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function NothingYet({ work }: Readonly<{ work: TestWork }>): ReactNode {
  return (
    <Frame testId={work.id} line={`${MODULE_WORDS[work.module]} · ${KIND_WORDS[work.kind]}`}>
      <CannotPreview head={PREVIEW.nothingTitle} line={PREVIEW.nothingLine} items={work.problems} />
      <ButtonLink variant="ink" href={formAddress(work.id)}>
        {PREVIEW.toForm}
      </ButtonLink>
    </Frame>
  );
}

/** The Test as its preview shows it; null when this Release cannot. */
function shownOf(test: AdminTest, sheet: TestSheet | null): PreviewTest | null {
  if (sheet === null || test.module === "speaking") return null;
  const { id, title, kind, minutes } = test;
  return { id, title, kind, minutes, module: test.module, sheet };
}

async function Previewable({ test, work }: Readonly<{ test: AdminTest; work: TestWork }>) {
  const db = getDatabase();
  const [sheet, names] = await Promise.all([sheetOf(db, test), tierNames(db)]);
  const shown = shownOf(test, sheet);
  const line = `${test.title} · ${KIND_WORDS[test.kind]}`;
  if (shown === null)
    return (
      <Frame testId={test.id} line={line}>
        <CannotPreview
          head={PREVIEW.laterTitle}
          line={PREVIEW.laterLine}
          items={test.laterRelease.length === 0 ? [] : [laterReleaseLine(test.laterRelease)]}
        />
      </Frame>
    );
  return (
    <Frame testId={test.id} line={line}>
      {unfinished(work) ? (
        <p className={bank["note"]}>
          <Info aria-hidden="true" strokeWidth={2.2} />
          <span>{PREVIEW.unfinished}</span>
        </p>
      ) : null}
      <PreviewFrame
        test={shown}
        tierName={names[2]}
        send={previewTestAction}
        chooseTheme={chooseTheme}
      />
    </Frame>
  );
}

/**
 * Previewing a Test (ticket 29, story 225): its newest version taken exactly as a Student takes
 * it, at computer width or in a window as narrow as a phone, then its Result as a Student on the
 * highest Tier sees it. Nothing is kept. A Test with no complete version yet says what is missing;
 * one whose latest changes are unfinished is previewed at its last complete version, and says so;
 * Speaking and a later Release's Question Types cannot be previewed in this Release.
 */
export default async function PreviewPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>): Promise<ReactNode> {
  await requireAdmin();
  const { id } = await params;
  const db = getDatabase();
  const [work, test] = await Promise.all([testWorkFor(db, id), testForAdmin(db, id)]);
  if (work === null) notFound();
  if (test === null) return <NothingYet work={work} />;
  return <Previewable test={test} work={work} />;
}
