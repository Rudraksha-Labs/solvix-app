import { z } from "zod";

import { IMPORT_LIMITS } from "@/lib/forms/test-import";
import { MODULES, TEST_KINDS } from "@/lib/test-format";

/**
 * Sending an import from the browser (story 211): one `.zip`, of one Test folder or many, sent
 * as it is; anything else is refused here (decision 207). The server checks everything again;
 * what it answers is checked too before it is shown.
 */

const testSchema = z.strictObject({
  folder: z.string(),
  title: z.string().nullable(),
  outcome: z.enum(["accepted", "draft", "refused"]),
  testId: z.string().nullable(),
  module: z.enum(MODULES).nullable(),
  kind: z.enum(TEST_KINDS).nullable(),
  problems: z.array(z.string()),
  reasons: z.array(z.string()),
  notes: z.array(z.string()),
});

export const reportSchema = z.strictObject({
  importId: z.string(),
  refusedWhole: z.string().nullable(),
  fileProblems: z.array(z.string()),
  tests: z.array(testSchema),
});
export type ShownReport = z.infer<typeof reportSchema>;

export type Sent =
  | { readonly ok: true; readonly report: ShownReport }
  | { readonly ok: false; readonly problem: string };

const MB = 1_000_000;
const TOO_LARGE = `The upload is larger than ${String(IMPORT_LIMITS.zipBytes / MB)} MB. Split it into smaller zips.`;
const FAILED = "The import did not go through. Check the connection and try again.";
export const ZIP_ONLY =
  "Choose one .zip file. Zip the Test folder, or a folder of Test folders, then choose the zip.";

/** What is sent: the one chosen `.zip`, as it is; null for anything else. */
export async function uploadOf(
  files: readonly File[],
): Promise<{ name: string; bytes: Uint8Array } | null> {
  const [first] = files;
  if (files.length !== 1 || first?.name.toLowerCase().endsWith(".zip") !== true) return null;
  return { name: first.name, bytes: new Uint8Array(await first.arrayBuffer()) };
}

function problemOf(status: number): string {
  return status === 413 ? TOO_LARGE : FAILED;
}

export async function sendImport(files: readonly File[]): Promise<Sent> {
  const upload = await uploadOf(files);
  if (upload === null) return { ok: false, problem: ZIP_ONLY };
  if (upload.bytes.byteLength > IMPORT_LIMITS.zipBytes) return { ok: false, problem: TOO_LARGE };
  try {
    const response = await fetch(
      `/api/admin/uploads/tests?name=${encodeURIComponent(upload.name.slice(0, 200))}`,
      {
        method: "POST",
        headers: { "content-type": "application/zip" },
        body: upload.bytes.slice(),
      },
    );
    if (!response.ok) return { ok: false, problem: problemOf(response.status) };
    const body = z.strictObject({ report: reportSchema }).safeParse(await response.json());
    return body.success ? { ok: true, report: body.data.report } : { ok: false, problem: FAILED };
  } catch {
    return { ok: false, problem: FAILED };
  }
}
