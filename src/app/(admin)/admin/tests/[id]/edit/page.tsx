import { ArrowLeft, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { fileStorage } from "@/modules/files";
import { testWorkFor, workAddresses } from "@/modules/question-bank";

import { requireAdmin } from "../../../../../_server/admin";
import { AdminPageHead } from "../../../_components/admin-page";
import styles from "../../_parts/bank.module.css";
import { TestForm } from "../../_form/test-form";

export const metadata: Metadata = { title: "Edit a Test" };

/**
 * A Test in the entry form (ticket 29; stories 215 to 225): its work as last saved, the files it
 * has with short-lived addresses, and what still stops publishing. A Test the form cannot hold
 * unchanged (Speaking, a Release 3 Question Type) says so and is changed by importing it again.
 */
/** Said instead of the form for a Test it cannot hold unchanged. */
function NotInForm({ id }: Readonly<{ id: string }>): ReactNode {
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
          It has a Module or a Question Type the form does not have yet. Download it, change the
          file, and import it again.
        </span>
      </p>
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
  if (test.work === null) return <NotInForm id={test.id} />;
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
