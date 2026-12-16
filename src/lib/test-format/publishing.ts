import {
  groupsOf,
  namedMedia,
  questionCount,
  sectionCount,
  testMinutes,
  youtubeIds,
} from "./contents";
import { YOUTUBE_PLACEHOLDER } from "./media";
import { LISTENING_CHECK_MINUTES, partStretches } from "./listening";
import type { ListeningTest, TestFile } from "./schema";
import {
  CURRENT_RELEASE,
  QUESTION_TYPES,
  QUESTION_TYPE_NAMES,
  SPEAKING_RELEASE,
  capitalised,
} from "./words";

/**
 * When a Test can be published (README sections 11 and 12): its shape for its Module and Test
 * Kind, every file it names present, and only what this Release can show. Each reason is in
 * words an Admin reads on the import report, the Question Bank list and the Test's page.
 */

/** What this Test uses that a later Release shows, with that Release (README section 12). */
export function laterReleaseParts(test: TestFile, release = CURRENT_RELEASE): string[] {
  const parts = new Map<string, number>();
  if (test.module === "speaking") parts.set("Speaking", SPEAKING_RELEASE);
  groupsOf(test).forEach((group) => {
    parts.set(QUESTION_TYPE_NAMES[group.type], QUESTION_TYPES[group.type].release);
  });
  return [...parts]
    .filter(([, from]) => from > release)
    .map(([name, from]) => `${name} (Release ${String(from)})`)
    .sort();
}

const MODULE_SHAPE = {
  reading: { what: "passages", parts: 3, questions: 40, minutes: 60 },
  listening: { what: "parts", parts: 4, questions: 40, minutes: null },
  writing: { what: "tasks", parts: 2, questions: null, minutes: 60 },
} as const;

function moduleShape(test: TestFile): string[] {
  if (test.module === "speaking")
    return test.speaking.parts.map((part) => part.part).join() === "1,2,3"
      ? []
      : ["a Speaking Module Test has Parts 1, 2 and 3"];
  const rule = MODULE_SHAPE[test.module];
  const count = sectionCount(test);
  const found = questionCount(test);
  return [
    count === rule.parts
      ? ""
      : `a ${capitalised(test.module)} Module Test has ${String(rule.parts)} ${rule.what} (this has ${String(count)})`,
    rule.questions === null || found === rule.questions
      ? ""
      : `it has ${String(rule.questions)} questions (this has ${String(found)})`,
    rule.minutes === null || testMinutes(test) === rule.minutes
      ? ""
      : `it lasts ${String(rule.minutes)} minutes`,
  ].filter((reason) => reason !== "");
}

const ONE_OF = { reading: "passage", listening: "part", writing: "task" } as const;

/** The longest an Express Mock lasts, its checking minute included. */
const EXPRESS_MINUTES = 15;

/**
 * A Listening Express file holds one to four parts; each becomes its own Express Mock on import
 * (decision 204), so each part must fit in an Express Mock with its checking minute.
 */
function listeningExpressShape(test: ListeningTest): string[] {
  const longest = EXPRESS_MINUTES - LISTENING_CHECK_MINUTES.express;
  const parts = test.listening.parts;
  return [
    ...(parts.length > 4
      ? [`a Listening Express file has 1 to 4 parts (this has ${String(parts.length)})`]
      : []),
    ...partStretches(test.listening).flatMap((part, index) =>
      part.to - part.from > longest * 60
        ? [
            `Part ${String(index + 1)} is longer than ${String(longest)} minutes; an Express Mock lasts ${String(EXPRESS_MINUTES)} minutes at most, with its checking minute`,
          ]
        : [],
    ),
  ];
}

function expressShape(test: TestFile): string[] {
  if (test.module === "listening") return listeningExpressShape(test);
  const count = sectionCount(test);
  const reasons =
    test.module === "speaking"
      ? count === 1
        ? []
        : ["a Speaking Express Test has one part"]
      : count === 1
        ? []
        : [`an Express Test has one ${ONE_OF[test.module]} (this has ${String(count)})`];
  return testMinutes(test) > 15
    ? [...reasons, "an Express Test lasts 15 minutes at most"]
    : reasons;
}

/** The files the Test names that are not there yet. */
export function missingMedia(test: TestFile, present: ReadonlySet<string>): string[] {
  return namedMedia(test)
    .map((item) => item.name)
    .filter((name) => !present.has(name))
    .sort();
}

/**
 * Why the Test cannot be published yet: none when it can. `present` holds the names of the
 * files the Test already has.
 */
export function publishProblems(
  test: TestFile,
  present: ReadonlySet<string>,
  release = CURRENT_RELEASE,
): string[] {
  const missing = missingMedia(test, present);
  const later = laterReleaseParts(test, release);
  return [
    ...(test.kind === "module" ? moduleShape(test) : expressShape(test)),
    ...(missing.length > 0 ? [`these files are missing: ${missing.join(", ")}`] : []),
    ...(youtubeIds(test).includes(YOUTUBE_PLACEHOLDER)
      ? ["the YouTube video id is still the placeholder"]
      : []),
    ...(later.length > 0
      ? [`it uses ${later.join(", ")}, which Solvix can publish from that Release`]
      : []),
  ];
}
