/**
 * The words of an Admin's preview of a Test (ticket 29, story 225), in sentence case with the
 * glossary's words. The highest Tier's name comes from the Settings, never from here (DS-9).
 */
export const PREVIEW = {
  sign: "Preview",
  title: "Preview this Test",
  line: "Take it as a Student would, at computer or phone width.",
  startHead: "Take the Test",
  kept: "Nothing is kept: no Attempt, no answers and no Monthly Allowance used.",
  start: "Start the preview",
  phone: "Open at phone width",
  phoneHint: "Opens the preview in a window as narrow as a phone.",
  length: (minutes: number) => `${String(minutes)} minutes`,
  unfinished:
    "Your latest changes are not complete yet, so this preview shows the last complete version of the Test.",
  nothingTitle: "Nothing to preview yet",
  nothingLine:
    "The Test has no complete version yet. Finish what is missing on its form, then preview it.",
  laterTitle: "This Test cannot be previewed yet",
  laterLine:
    "Speaking and the Question Types a later Release brings cannot be previewed in this Release.",
  toForm: "Back to the form",
  again: "Take it again",
  leaveNote: "This is a preview: nothing you answer is kept.",
  frameTitle: (title: string) => `Preview: ${title}`,
  resultNote: (tier: string) =>
    `Preview: the Result as a ${tier} Student sees it. Nothing was kept.`,
  failed: "The preview could not be marked. Check your connection, then take it again.",
  gone: "This Test cannot be previewed now: it was deleted, or its content changed Module.",
} as const;

/** The address of the Test's form. */
export function formAddress(testId: string): string {
  return `/admin/tests/${testId}/edit`;
}

/** The address of the Test's preview. */
export function previewAddress(testId: string): string {
  return `/admin/tests/${testId}/preview`;
}
