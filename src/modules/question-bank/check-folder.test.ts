import { checkTest, publishProblems, type TestFile } from "@/lib/test-format";
import { AUDIO } from "@tests/support/file-fixtures";
import { formatFolders } from "@tests/support/format-checker";

import { checkFolder, fileProblems, realEnding } from "./check-folder";

// Ticket 17 (README sections 3 and 11): a file's real kind from its first bytes, the checker's
// words for a file's problems, and why an Express Test cannot be published yet.

const ascii = (text: string): Uint8Array => new TextEncoder().encode(text);
const at = (offset: number, text: string): Uint8Array =>
  new Uint8Array([...new Uint8Array(offset), ...ascii(text)]);

const EXAMPLES = formatFolders("examples");

function example(name: string): Record<string, unknown> {
  const bytes = EXAMPLES.find((folder) => folder.name === name)?.files["test.json"];
  const json: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (typeof json !== "object" || json === null) throw new Error("not an object");
  return { ...json };
}

function parsed(raw: Record<string, unknown>): TestFile {
  const checked = checkTest(raw);
  if (!checked.ok) throw new Error(checked.problems.join("\n"));
  return checked.test;
}

describe("a file's real kind (README section 3)", () => {
  it.each([
    { what: "an MP3 with a tag", head: ascii("ID3abc"), ending: ".mp3" },
    {
      what: "an MP3 frame without a tag",
      head: new Uint8Array([0xff, 0xfb, 0x90]),
      ending: ".mp3",
    },
    { what: "an M4A", head: at(4, "ftypM4A "), ending: ".m4a" },
    { what: "JSON after spaces", head: ascii("  \n{"), ending: ".json" },
    { what: "a JSON list", head: ascii("["), ending: ".json" },
    { what: "HTML", head: ascii("<html>"), ending: null },
    { what: "nothing", head: new Uint8Array(), ending: null },
  ])("knows $what", ({ head, ending }) => {
    expect(realEnding(head)).toBe(ending);
  });

  it("accepts a JPEG named .jpeg, and names what a disguised file really is", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(fileProblems("chart.jpeg", { ok: true, bytes: jpeg, over: false })).toEqual([]);
    expect(fileProblems("a.png", { ok: true, bytes: AUDIO.mp3, over: false })).toEqual([
      '"a.png" is not really a PNG file (its contents say MP3); an upload refuses it',
    ]);
    expect(fileProblems("a.mp3", { ok: true, bytes: ascii("hello"), over: false })).toEqual([
      '"a.mp3" is not really a MP3 file (its contents say something else); an upload refuses it',
    ]);
  });

  it("words a damaged file, a bad name and a file over its limit", () => {
    expect(fileProblems("a.mp3", { ok: false })).toEqual([
      '"a.mp3" could not be unpacked from the zip; it is damaged',
    ]);
    expect(fileProblems("My Chart.mp3", { ok: true, bytes: AUDIO.mp3, over: true })).toEqual([
      '"My Chart.mp3": file names use small letters, digits, hyphens and dots only, no spaces',
      '"My Chart.mp3" is larger than 50 MB',
    ]);
  });

  it("gives a refused folder's title only when it is text", () => {
    const files = (json: string) =>
      new Map([["test.json", { ok: true as const, bytes: ascii(json), over: false }]]);
    expect(checkFolder(files('{"title": 7}'))).toMatchObject({ ok: false, title: null });
    expect(checkFolder(files("[1]"))).toMatchObject({ ok: false, title: null });
    expect(checkFolder(new Map())).toMatchObject({ ok: false, title: null });
  });
});

describe("when an Express Test can be published (README section 11)", () => {
  it("has one passage and lasts 15 minutes at most", () => {
    const reading = example("reading-express-rooftop-gardens");
    expect(publishProblems(parsed(reading), new Set())).toEqual([]);
    expect(publishProblems(parsed({ ...reading, minutes: 20 }), new Set())).toEqual([
      "an Express Test lasts 15 minutes at most",
    ]);
  });

  it("is one Speaking part for a Speaking Express Test", () => {
    const speaking = { ...example("speaking-module-hometown-and-travel"), kind: "express" };
    expect(publishProblems(parsed(speaking), new Set())).toEqual(
      expect.arrayContaining(["a Speaking Express Test has one part"]),
    );
  });
});
