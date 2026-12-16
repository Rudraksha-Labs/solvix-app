import { ArrowLeft, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { fileStorage } from "@/modules/files";
import {
  listeningTimes,
  testWorkFor,
  workAddresses,
  type PartTimes,
} from "@/modules/question-bank";

import { requireAdmin } from "../../../../../_server/admin";
import { AdminPageHead } from "../../../_components/admin-page";
import styles from "../../_parts/bank.module.css";
import { TestForm } from "../../_form/test-form";
import { TimesOnly } from "../../_form/times-only";

export const metadata: Metadata = { title: "Edit a Test" };

/**
 * A Test in the entry form (ticket 29; stories 215 to 225): its work as last saved, the files it
 * has with short-lived addresses, and what still stops publishing. A Test the form cannot hold
 * unchanged (Speaking, Matching Sentence Endings, or an imported file not written as the form
 * writes it) says so and is changed by importing it again; a Listening Test's times can still be
 * changed here (spec story 29).
 */
/** Said instead of the form for a Test it cannot hold unchanged. */
function NotInForm({
  id,
  times,
}: Readonly<{ id: string; times: readonly PartTimes[] | null }>): ReactNode {
  return (
    <div className={styles["page"]}>
      <Link className={styles["back"]} href={`/admin/tests/${id}`}>
        <ArrowLeft aria-hidden="true" strokeWidth={2.2} />
        The Test
      </Link>
      <AdminPageHead
        title="This Test cannot be edited in the form"
        line="Change it by importing it again."
      />
      <p className={styles["note"]}>
        <Info aria-hidden="true" strokeWidth={2.2} />
        <span>
          It has a Module or a Question Type the form does not have yet, or its file is not written
          as the form writes it. Download it, change the file, and import it again.
          {times === null ? null : " Each part's times can be changed below."}
        </span>
      </p>
      {times === null ? null : <TimesOnly testId={id} first={times} />}
    </div>
  );
}

export default async function EditTestPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>): Promise<ReactNode> {
  await requireAdmin();
  const db = getDatabase();
  const test = await testWorkFor(db, (await params).id);
  if (test === null) notFound();
  if (test.work === null)
    return <NotInForm id={test.id} times={await listeningTimes(db, test.id)} />;
  const addresses = await workAddresses(db, fileStorage(), { testId: test.id, at: new Date() });
  return (
    <TestForm
      start={{
        ...{ id: test.id, state: test.state, timesTaken: test.timesTaken, work: test.work },
        ...{ present: test.present, videos: test.videos, problems: test.problems },
        version: test.version,
        files: Object.fromEntries(addresses.map((item) => [item.name, item.url])),
      }}
    />
  );
}
