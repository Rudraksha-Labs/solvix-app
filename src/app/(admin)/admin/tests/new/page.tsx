import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { requireAdmin } from "../../../../_server/admin";
import { AdminPageHead } from "../../_components/admin-page";
import { Chooser } from "../_form/chooser";
import styles from "../_parts/bank.module.css";

export const metadata: Metadata = { title: "Add a Test" };

/** Adding a Test by hand (story 215): choose its Module and Test Kind, then open the form. */
export default async function NewTestPage(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <div className={styles["page"]}>
      <div>
        <Link className={styles["back"]} href="/admin/tests">
          <ArrowLeft aria-hidden="true" strokeWidth={2.2} />
          Question Bank
        </Link>
        <AdminPageHead
          title="Add a Test"
          line="Build a Test in a form instead of a file. It starts as a Draft."
        />
      </div>
      <Chooser />
    </div>
  );
}
