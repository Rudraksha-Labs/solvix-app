import { ArrowLeft, Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { EXAMPLE_FOLDERS, WHOLE_KIT } from "@/modules/question-bank";

import { requireAdmin } from "../../../../_server/admin";
import { AdminPageHead } from "../../_components/admin-page";
import styles from "../_parts/bank.module.css";
import { FormatGuide } from "../_parts/format-guide";

export const metadata: Metadata = { title: "The Standard Test Format" };

function DownloadLink({ name, words }: Readonly<{ name: string; words: string }>): ReactNode {
  return (
    <a className={styles["name"]} href={`/api/admin/test-format/${name}`} download={`${name}.zip`}>
      <Download aria-hidden="true" className={styles["icon"]} strokeWidth={2.2} />
      {words}
    </a>
  );
}

/**
 * The Standard Test Format (story 232): how to prepare a Test folder, the safety rules, when a
 * Test can be published; the whole folder (full reference, guide, AI instructions, checker,
 * templates and examples) and each example folder to download.
 */
export default async function FormatPage(): Promise<ReactNode> {
  await requireAdmin();
  return (
    <div className={styles["formatPage"]}>
      <div>
        <Link className={styles["back"]} href="/admin/tests">
          <ArrowLeft aria-hidden="true" strokeWidth={2.2} />
          Question Bank
        </Link>
        <AdminPageHead
          title="The Standard Test Format"
          line="How a Test is written as files, so it can be imported without retyping."
        />
      </div>
      <section className={styles["card"]} aria-labelledby="fm-get">
        <h2 id="fm-get">Download</h2>
        <p className={styles["hint"]}>
          The whole folder holds the full reference (README.md), the guide for people, the
          instructions to give an AI, the checker, a template for each kind and the examples.
        </p>
        <DownloadLink name={WHOLE_KIT} words="The whole format folder (.zip)" />
        <h3>Examples, each ready to import</h3>
        <ul className={styles["files"]}>
          {EXAMPLE_FOLDERS.map((name) => (
            <li key={name}>
              <DownloadLink name={name} words={name} />
            </li>
          ))}
        </ul>
      </section>
      <FormatGuide />
    </div>
  );
}
