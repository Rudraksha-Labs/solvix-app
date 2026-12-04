import { blankWork } from "@/lib/test-form";

import { checkLinkForm, newTestForm, saveWorkForm, videoIdOf } from "./question-bank";

// Ticket 29 (stories 215, 220 and 223): the entry form's own forms, and reading a video's id from
// the link an Admin pastes. One schema, used by the page and checked again by the server.

const ID = "dQw4w9WgXcQ";

describe("a YouTube link", () => {
  it.each([
    [ID],
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://m.youtube.com/watch?v=${ID}&t=30s`],
    [`http://youtube.com/embed/${ID}`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/live/${ID}`],
    [`https://youtu.be/${ID}?si=abc`],
    [`https://www.youtube-nocookie.com/embed/${ID}`],
    [`  https://youtu.be/${ID}  `],
  ])("finds the video's id in %s", (link) => {
    expect(videoIdOf(link)).toBe(ID);
  });

  it.each([
    [""],
    ["not a link"],
    [`ftp://youtube.com/watch?v=${ID}`],
    [`javascript:alert(1)//${ID}`],
    [`https://example.com/watch?v=${ID}`],
    ["https://www.youtube.com/watch?v=short"],
    ["https://www.youtube.com/watch"],
    ["https://youtu.be/"],
  ])("finds no video in %s", (link) => {
    expect(videoIdOf(link)).toBeNull();
  });
});

describe("the entry form's forms", () => {
  it("starts a Test of a form Module and Test Kind only", () => {
    expect(newTestForm.schema.safeParse({ module: "writing", kind: "module" }).success).toBe(true);
    expect(newTestForm.schema.safeParse({ module: "speaking", kind: "module" }).success).toBe(
      false,
    );
  });

  it("reads the work as JSON and checks it, refusing text that is not", () => {
    const testId = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
    const work = JSON.stringify(blankWork("reading", "express"));
    expect(saveWorkForm.schema.safeParse({ testId, work }).success).toBe(true);
    expect(saveWorkForm.schema.safeParse({ testId, work: "{" }).success).toBe(false);
    expect(saveWorkForm.schema.safeParse({ testId, work: "[]" }).success).toBe(false);
  });

  it("checks a video id of eleven safe characters", () => {
    const testId = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
    expect(checkLinkForm.schema.safeParse({ testId, videoId: ID }).success).toBe(true);
    expect(checkLinkForm.schema.safeParse({ testId, videoId: "a/b" }).success).toBe(false);
  });
});
