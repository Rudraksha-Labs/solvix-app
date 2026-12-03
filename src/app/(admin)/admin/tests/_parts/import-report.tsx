import { CircleCheck, CircleX, PencilLine } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./bank.module.css";
import type { ShownReport } from "./send-import";
import { KIND_WORDS, MODULE_WORDS, placeAndRest, reportHead } from "./words";

type ShownTest = ShownReport["tests"][number];

const OUTCOME = {
  accepted: { Icon: CircleCheck, words: "Imported" },
  draft: { Icon: PencilLine, words: "Imported as a Draft" },
  refused: { Icon: CircleX, words: "Not imported" },
} as const;

/** A problem with its place in bold ("Question 3: …"), as typed: never HTML. */
function Problem({ text }: Readonly<{ text: string }>): ReactNode {
  const [place, rest] = placeAndRest(text);
  return (
    <li>
      {place === "" ? null : <b>{place}</b>}
      {rest}
    </li>
  );
}

function Lines({ items, label }: Readonly<{ items: readonly string[]; label: string }>): ReactNode {
  if (items.length === 0) return null;
  return (
    <ol className={styles["plain"]} aria-label={label}>
      {items.map((item, index) => (
        <Problem key={`${String(index)}-${item}`} text={item} />
      ))}
    </ol>
  );
}

function testName(test: ShownTest): string {
  const name = test.title ?? (test.folder === "" ? "The chosen files" : test.folder);
  return test.folder === "" || test.title === null ? name : `${name} (${test.folder})`;
}

function What({ test }: Readonly<{ test: ShownTest }>): ReactNode {
  if (test.module === null || test.kind === null) return null;
  return (
    <p className={styles["hint"]}>
      {MODULE_WORDS[test.module]} · {KIND_WORDS[test.kind]}
    </p>
  );
}

function TestResult({ test }: Readonly<{ test: ShownTest }>): ReactNode {
  const { Icon, words } = OUTCOME[test.outcome];
  return (
    <li className={styles["result"]} data-kind={test.outcome}>
      <h3 className={styles["resultHead"]}>
        <Icon aria-hidden="true" strokeWidth={2.4} />
        <span>
          {words}: {testName(test)}
        </span>
      </h3>
      <What test={test} />
      {test.outcome === "refused" ? (
        <p className={styles["hint"]}>
          Nothing was kept. Every problem is listed; fix them all and import it again.
        </p>
      ) : null}
      <Lines items={test.problems} label="Problems" />
      {test.reasons.length === 0 ? null : (
        <p className={styles["label"]}>Cannot be published yet:</p>
      )}
      <Lines items={test.reasons} label="Why it cannot be published yet" />
      <Lines items={test.notes} label="Notes" />
      {test.testId === null ? null : (
        <Link className={styles["name"]} href={`/admin/tests/${test.testId}`}>
          {test.outcome === "draft" ? "Open the Draft" : "Open the Test"}
        </Link>
      )}
    </li>
  );
}

/**
 * What an import reports (story 212): the whole upload refused, or every Test as imported,
 * imported as a Draft with why it cannot be published yet, or not imported with every problem
 * at once; and the files refused before any Test was read. All shown as plain text.
 */
export function ImportReportView({ report }: Readonly<{ report: ShownReport }>): ReactNode {
  return (
    <section className={styles["card"]} aria-labelledby="im-report">
      <h2 id="im-report">{reportHead(report)}</h2>
      {report.refusedWhole === null ? null : (
        <p className={styles["refusal"]}>
          {report.refusedWhole}. Nothing was added to the Question Bank.
        </p>
      )}
      {report.fileProblems.length === 0 ? null : (
        <div className={styles["result"]} data-kind="refused">
          <p className={styles["label"]}>Files refused before any Test was read:</p>
          <Lines items={report.fileProblems} label="Files refused" />
        </div>
      )}
      <ul className={styles["results"]}>
        {report.tests.map((test, index) => (
          <TestResult key={`${String(index)}-${test.folder}`} test={test} />
        ))}
      </ul>
    </section>
  );
}
