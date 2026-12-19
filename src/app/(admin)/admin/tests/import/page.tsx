import { ArrowLeft, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { getDatabase } from "@/lib/db";
import { adminNamesByIds } from "@/modules/accounts";
import { recentImports } from "@/modules/question-bank";

import { requireAdmin } from "../../../../_server/admin";
import { AdminPageHead } from "../../_components/admin-page";
import styles from "../_parts/bank.module.css";
import { ImportForm } from "../_parts/import-form";
import { RecentImports } from "../_parts/recent-imports";

export const metadata: Metadata = { title: "Import a Test" };

/**
 * Import a Test (stories 211 to 214; prototype: Admin, Import a Test): choose one `.zip` of one
 * Test folder or many (decision 207), see what came of every Test, and the latest imports.
 */
export default async function ImportPage(): Promise<ReactNode> {
  await requireAdmin();
  const db = getDatabase();
  const imports = await recentImports(db);
  const names = await adminNamesByIds(db, [...new Set(imports.map((item) => item.importedBy))]);
  return (
    <div className={styles["page"]}>
      <div>
        <Link className={styles["back"]} href="/admin/tests">
          <ArrowLeft aria-hidden="true" strokeWidth={2.2} />
          Question Bank
        </Link>
        <AdminPageHead
          title="Import a Test"
          line="Add Tests from folders in the Standard Test Format."
        />
      </div>
      <p className={styles["note"]}>
        <Info aria-hidden="true" strokeWidth={2.2} />
        <span>
          Every imported Test arrives as a Draft that Students cannot see.{" "}
          <Link href="/admin/tests/format">Read the Standard Test Format and its examples</Link>.
        </span>
      </p>
      <ImportForm />
      <RecentImports imports={imports} names={names} now={new Date()} />
    </div>
  );
}
