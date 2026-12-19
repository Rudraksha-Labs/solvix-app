/**
 * The Test entry form's work (ticket 29; stories 215 to 225; ADR 0009): what an Admin builds by
 * hand, kept even while unfinished, turned into a value of the Standard Test Format for the same
 * schema an import is checked by. Pure and safe in the browser: the form edits with it and the
 * Question Bank module checks and keeps it.
 */
export {
  checkWork,
  formWords,
  KIND_CHOICE_PROBLEM,
  listeningLengths,
  listeningWorkMinutes,
  problemSection,
  workCount,
} from "./check";
export type { WorkCheck, WorkCount } from "./check";
export {
  addGroup,
  addGroupOption,
  addHeading,
  changeGroup,
  changeGroupFields,
  changeGroupOption,
  changeGroupType,
  changeHeading,
  copyGroup,
  moveGroup,
  removeGroup,
  removeGroupOption,
  removeHeading,
} from "./edit-groups";
export type { GroupAt, GroupFields } from "./edit-groups";
export {
  addAnswer,
  addOption,
  addQuestion,
  changeOption,
  changeQuestion,
  changeQuestionFields,
  changeWhyNot,
  chooseAnswer,
  toggleAnswer,
  chooseParagraph,
  copyQuestion,
  moveQuestion,
  OPTIONS_MAX,
  OPTIONS_MIN,
  removeAnswer,
  removeOption,
  removeQuestion,
  tidyAnswer,
} from "./edit-questions";
export type { AddAnswer, QuestionAt, QuestionFields } from "./edit-questions";
export {
  addSection,
  canAddSection,
  changeGroups,
  changeParagraphs,
  changePart,
  changePassage,
  changePartTimes,
  changeRecording,
  changeTask,
  changeTop,
  copySection,
  moveSection,
  removeSection,
  sectionCount,
} from "./edit-sections";
export type { SectionMove, TopChange } from "./edit-sections";
export { fromTestFile, sameValue } from "./from-format";
export { changeAt, insertAt, moveAt, removeAt } from "./list";
export {
  groupRanges,
  letterAt,
  ownGap,
  questionTotal,
  romanAt,
  sectionRange,
  numbersPerQuestion,
  textWithNumbers,
  textWithOwnGaps,
} from "./numbers";
export type { GroupRange } from "./numbers";
export {
  blankListening,
  blankWork,
  EXPRESS_MINUTES_MAX,
  INSTRUCTIONS,
  MODULE_RULES,
  newGroup,
  newQuestion,
} from "./shapes";
export { toTestFile } from "./to-format";
export type { FormatValue } from "./to-format";
export { FORM_TYPES, WORK_LIMITS, workSchema } from "./work";
export type {
  FormKind,
  FormModule,
  FormType,
  ListeningWork,
  ReadingWork,
  Work,
  WorkChoice,
  WorkGroup,
  WorkPart,
  WorkRecording,
  WorkPassage,
  WorkQuestion,
  WorkTask,
  WritingWork,
} from "./work";
