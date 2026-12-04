import type { Executor } from "@/lib/db";
import { publishProblems, type TestFile } from "@/lib/test-format";

import { mediaNames } from "./reads";
import { recordingProblems, recordingsOf } from "./recordings";

/**
 * Why a version cannot be published, or taken (README section 11; ticket 26): its shape, its
 * missing files, a later Release, and its Listening recordings. Publishing also needs every
 * YouTube video checked; a Student's start only needs none found broken.
 */
export async function versionProblems(
  db: Executor,
  version: { readonly versionId: string; readonly test: TestFile },
  when: "publish" | "take",
): Promise<readonly string[]> {
  const present = (await mediaNames(db, [version.versionId])).get(version.versionId);
  const parts = (await recordingsOf(db, [version])).get(version.versionId) ?? [];
  return [
    ...publishProblems(version.test, present ?? new Set<string>()),
    ...recordingProblems(parts, when),
  ];
}
