import type { PartRecording } from "@/modules/question-bank";

import {
  checkedWords,
  durationWords,
  partHead,
  partSource,
  partStateLine,
  RECORDING_WORDS,
} from "./recording-words";

// Ticket 26 (prototype: Admin, Question Bank's Recording column and a Listening Test's page):
// the words of a recording's state, always a word beside its colour (DS-4).

const part = (change: Partial<PartRecording>): PartRecording => ({
  part: 2,
  source: "youtube",
  ref: "abcdefghijk",
  state: "plays",
  fileId: null,
  seconds: null,
  listed: null,
  problem: null,
  ...change,
});

describe("the recording's words", () => {
  it("names each state as the list shows it", () => {
    expect(RECORDING_WORDS).toEqual({
      plays: "Plays",
      broken: "Cannot be played",
      unchecked: "Not checked",
      missing: "No recording yet",
    });
  });

  it("heads a part, or the one recording of an Express Test", () => {
    expect(partHead(part({}), 4)).toBe("Part 2: the recording");
    expect(partHead(part({ part: 1 }), 1)).toBe("The recording");
  });

  it("says where the recording is", () => {
    expect(partSource(part({}))).toBe("A YouTube video: abcdefghijk");
    expect(partSource(part({ source: "audio", ref: "part-2.mp3" }))).toBe(
      "An audio file: part-2.mp3",
    );
    expect(partSource(part({ ref: "REPLACE_WITH_VIDEO_ID", state: "missing" }))).toBe(
      "A YouTube video: no video id yet",
    );
  });

  it("gives a length in minutes and seconds", () => {
    expect(durationWords(252)).toBe("4 min 12 s");
    expect(durationWords(60)).toBe("1 min 0 s");
    expect(durationWords(45)).toBe("45 s");
  });

  it("says what the last check found", () => {
    expect(partStateLine(part({ seconds: 252, listed: "unlisted" }))).toBe(
      "Plays, 4 min 12 s, unlisted",
    );
    expect(partStateLine(part({ source: "audio" }))).toBe("Plays");
    expect(
      partStateLine(part({ state: "broken", problem: "the YouTube video is private or removed" })),
    ).toBe("Cannot be played: the YouTube video is private or removed");
    expect(partStateLine(part({ state: "unchecked" }))).toBe("Not checked yet");
    expect(partStateLine(part({ state: "missing", source: "audio" }))).toBe(
      "No file yet: add it under Pictures and recordings",
    );
    expect(partStateLine(part({ state: "missing" }))).toBe(
      "No video id yet: write it in the Test's file",
    );
  });

  it("says what checking again found", () => {
    expect(checkedWords({ ok: true, plays: 4, broken: 0, unchecked: 0 })).toEqual({
      text: "Checked. Every recording plays.",
      failed: false,
    });
    expect(checkedWords({ ok: true, plays: 3, broken: 1, unchecked: 0 })).toEqual({
      text: "Checked. 1 recording cannot be played.",
      failed: true,
    });
    expect(checkedWords({ ok: true, plays: 1, broken: 2, unchecked: 1 })).toEqual({
      text: "Checked. 2 recordings cannot be played. YouTube could not be asked about 1; try again later.",
      failed: true,
    });
    expect(checkedWords({ ok: true, plays: 0, broken: 0, unchecked: 2 })).toEqual({
      text: "YouTube could not be asked about 2; try again later.",
      failed: true,
    });
    expect(checkedWords({ ok: false, reason: "not_found" })).toEqual({
      text: "This Test was not found. It may have been deleted.",
      failed: true,
    });
    expect(checkedWords(null)).toEqual({
      text: "The recordings could not be checked. Try again.",
      failed: true,
    });
  });
});
