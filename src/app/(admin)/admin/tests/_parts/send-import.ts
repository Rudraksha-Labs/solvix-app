import { z } from "zod";

import { IMPORT_LIMITS } from "@/lib/forms/test-import";
import { MODULES, TEST_KINDS } from "@/lib/test-format";
import { zipFiles } from "@/lib/zip";

/**
 * Sending an import from the browser (story 211): one `.zip` is sent as it is; the files of one
 * Test folder chosen together are zipped here first. The server checks everything again; what
 * it answers is checked too before it is shown.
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

/** What is sent: a chosen `.zip` as it is, or the chosen files zipped as one folder. */
export async function uploadOf(
  files: readonly File[],
): Promise<{ name: string; bytes: Uint8Array }> {
  const [first] = files;
  if (files.length === 1 && first?.name.toLowerCase().endsWith(".zip") === true)
    return { name: first.name, bytes: new Uint8Array(await first.arrayBuffer()) };
  const pieces = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );
  return { name: first?.name ?? "upload", bytes: zipFiles(pieces) };
}

function problemOf(status: number): string {
  return status === 413 ? TOO_LARGE : FAILED;
}

export async function sendImport(files: readonly File[]): Promise<Sent> {
  const upload = await uploadOf(files);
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
