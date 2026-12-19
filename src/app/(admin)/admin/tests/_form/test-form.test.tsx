import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import { blankWork, checkWork, workSchema, type Work } from "@/lib/test-form";

import { TestForm, type FormStart } from "./test-form";

// Ticket 29 (stories 215 to 218, 223; prototype: Admin, Add a Test): a Reading Test built in the
// form. Each Question Type is added, edited and removed through the screen, with its accepted
// answers, explanation and `whyNot` reasons; what is saved is checked by the same schema and the
// same format check as an import.

const forms = vi.hoisted(() => ({
  saveTestWorkAction: vi.fn(),
  checkLinkAction: vi.fn(),
  createTestAction: vi.fn(),
}));
vi.mock("../form-actions", () => forms);
const actions = vi.hoisted(() => ({
  publishTestAction: vi.fn(),
  hideTestAction: vi.fn(),
  copyTestAction: vi.fn(),
  deleteTestAction: vi.fn(),
}));
vi.mock("../actions", () => actions);
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

function startWith(work: Work, problems: readonly string[] = []): FormStart {
  return {
    ...{ id: ID, state: "draft", timesTaken: 0, work, files: {} },
    ...{ present: [], videos: {}, problems, version: null },
  };
}

function show(work: Work = blankWork("reading", "express")): void {
  render(
    <ToastProvider>
      <TestForm start={startWith(work)} />
    </ToastProvider>,
  );
}

/** The work of the last save, read as the server reads it. */
function lastSaved(): Work {
  const data: unknown = forms.saveTestWorkAction.mock.calls.at(-1)?.[1];
  if (!(data instanceof FormData)) throw new Error("Nothing was saved.");
  const text = data.get("work");
  return workSchema.parse(JSON.parse(typeof text === "string" ? text : ""));
}

/** Saves now through Publish, which saves the newest work first. */
async function saveNow(): Promise<Work> {
  const before = forms.saveTestWorkAction.mock.calls.length;
  fireEvent.click(screen.getAllByRole("button", { name: "Publish" })[0] ?? document.body);
  await waitFor(() => {
    expect(forms.saveTestWorkAction.mock.calls.length).toBeGreaterThan(before);
  });
  return lastSaved();
}

function type(label: string | RegExp, text: string, within_: HTMLElement = document.body): void {
  fireEvent.change(within(within_).getByLabelText(label), { target: { value: text } });
}

function readingGroups(
  work: Work,
): Extract<Work, { module: "reading" }>["passages"][number]["groups"] {
  if (work.module !== "reading") throw new Error("Not a Reading Test.");
  return work.passages[0]?.groups ?? [];
}

function addGroup(name: string): HTMLElement {
  fireEvent.change(screen.getByLabelText("Question Type of the new group"), {
    target: { value: name },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add a question group" }));
  const groups = screen.getAllByRole("region").filter((item) => item.tagName === "SECTION");
  const group = groups.at(-1);
  if (group === undefined) throw new Error("No group was added.");
  return group;
}

beforeEach(() => {
  Object.values(forms).forEach((action) => action.mockReset());
  forms.saveTestWorkAction.mockResolvedValue({
    ok: true,
    data: { ok: true, version: null, present: [], videos: {}, problems: ["A thing to fix"] },
  });
  router.push.mockReset();
});

describe("the form's details", () => {
  it("shows the Module and Test Kind locked, the count, and saves the title and length", async () => {
    show();
    expect(screen.getByRole("heading", { level: 1, name: "Untitled Test" })).toBeInTheDocument();
    expect(screen.getByText("Fixed once the Test is started.")).toBeInTheDocument();
    expect(screen.getAllByText("0 questions").length).toBeGreaterThan(0);
    type("Title", "Coastal towns");
    type("Length in minutes", "12");
    expect(screen.getByRole("heading", { level: 1, name: "Coastal towns" })).toBeInTheDocument();
    const saved = await saveNow();
    expect(saved).toMatchObject({ title: "Coastal towns", minutes: 12, module: "reading" });
  });

  it("saves by itself a moment after a change, and says so", async () => {
    show();
    type("Title", "Rivers");
    expect(screen.getByText("Not saved yet")).toBeInTheDocument();
    await waitFor(
      () => {
        expect(forms.saveTestWorkAction).toHaveBeenCalledTimes(1);
      },
      { timeout: 3000 },
    );
    await waitFor(() => {
      expect(screen.getByText("Saved as a Draft")).toBeInTheDocument();
    });
    expect(lastSaved().title).toBe("Rivers");
  });

  // Ticket 03 (spec "No repeats"): the server refuses work that repeats another Test's recording.
  it("says when a save is refused for repeating a recording, and lists why", async () => {
    const why = 'The recording: this video is already used by a Module Mock, "Around town"';
    forms.saveTestWorkAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "repeats", problems: [why] },
    });
    show();
    type("Title", "Rivers");
    expect(
      await screen.findByText(
        "Not saved: the recording repeats another Test's. See what to fix.",
        undefined,
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "1 thing to fix" }).length).toBeGreaterThan(0);
  });

  it("refuses Publish with the reasons listed while something is missing", async () => {
    show();
    await saveNow();
    const panel = await screen.findByRole("alert");
    expect(within(panel).getByText("This Test cannot be published yet")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "A thing to fix" })).toBeInTheDocument();
    expect(actions.publishTestAction).not.toHaveBeenCalled();
  });

  it("asks before publishing once nothing is missing", async () => {
    forms.saveTestWorkAction.mockResolvedValue({
      ok: true,
      data: { ok: true, version: 1, present: [], videos: {}, problems: [] },
    });
    show();
    await saveNow();
    expect(await screen.findByRole("dialog", { name: /^Publish/ })).toBeInTheDocument();
  });
});

describe("Reading: passages and paragraphs", () => {
  it("adds, moves and removes paragraphs, lettered in order", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add a paragraph" }));
    type("Paragraph A", "First");
    type("Paragraph B", "Second");
    fireEvent.click(screen.getByRole("button", { name: "Move paragraph B up" }));
    expect(screen.getByLabelText("Paragraph A")).toHaveValue("Second");
    fireEvent.click(screen.getByRole("button", { name: "Remove paragraph B" }));
    const saved = await saveNow();
    expect(saved.module === "reading" ? saved.passages[0]?.paragraphs : null).toEqual(["Second"]);
  });

  it("adds a passage, and the next passage's questions number on from the first", () => {
    show();
    addGroup("multiple_choice");
    fireEvent.click(screen.getByRole("button", { name: "Add a passage" }));
    expect(screen.getByRole("tab", { name: /Passage 2/ })).toHaveAttribute("aria-selected", "true");
    addGroup("multiple_choice");
    expect(screen.getByRole("article", { name: "Question 2" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Move passage 2 up" }));
    expect(screen.getByRole("article", { name: "Question 1" })).toBeInTheDocument();
  });
});

describe("Multiple Choice", () => {
  it("adds a question with its options, the correct one, reasons and explanation", async () => {
    show();
    const group = addGroup("multiple_choice");
    type("The words of question 1", "Why did the town grow?", group);
    ["A port", "A mine", "A road", "A fair"].forEach((text, index) => {
      type(`Option ${"ABCD"[index] ?? ""} of question 1`, text, group);
    });
    fireEvent.click(within(group).getByLabelText("Option B is correct"));
    type("Why A is wrong", "The port came later.", group);
    type("Why the answer to question 1 is right", "Paragraph C says the mine opened first.", group);
    type("Where the answer to question 1 is found", "C", group);
    const question = readingGroups(await saveNow())[0]?.questions[0];
    expect(question).toMatchObject({
      prompt: "Why did the town grow?",
      answers: ["B"],
      explanation: "Paragraph C says the mine opened first.",
      source: "C",
    });
    expect(question?.options[0]).toEqual({ text: "A port", whyNot: "The port came later." });
  });

  it("adds and removes options, keeping at least three, the answer following its option", async () => {
    show();
    const group = addGroup("multiple_choice");
    fireEvent.click(within(group).getByLabelText("Option C is correct"));
    fireEvent.click(within(group).getByRole("button", { name: "Remove option A of question 1" }));
    expect(within(group).getByLabelText("Option B is correct")).toBeChecked();
    expect(
      within(group).getByRole("button", { name: "Remove option A of question 1" }),
    ).toBeDisabled();
    fireEvent.click(within(group).getByRole("button", { name: "Add an option" }));
    const saved = readingGroups(await saveNow())[0]?.questions[0];
    expect(saved?.options).toHaveLength(4);
    expect(saved?.answers).toEqual(["B"]);
  });

  it("copies, moves and removes a question, renumbering the rest", () => {
    show();
    const group = addGroup("multiple_choice");
    type("The words of question 1", "First", group);
    fireEvent.click(within(group).getByRole("button", { name: "Copy question 1" }));
    type("The words of question 2", "Second", group);
    fireEvent.click(within(group).getByRole("button", { name: "Move question 2 up" }));
    expect(within(group).getByLabelText("The words of question 1")).toHaveValue("Second");
    fireEvent.click(within(group).getByRole("button", { name: "Remove question 1" }));
    expect(within(group).getByLabelText("The words of question 1")).toHaveValue("First");
    expect(within(group).queryByLabelText("The words of question 2")).toBeNull();
  });
});

describe("True / False / Not Given and Yes / No / Not Given", () => {
  it("chooses the answer and says why each other choice is wrong", async () => {
    show();
    const group = addGroup("true_false_not_given");
    type("The statement of question 1", "The town had a port.", group);
    fireEvent.click(within(group).getByRole("radio", { name: "FALSE" }));
    type("Why TRUE is wrong", "No port is named.", group);
    expect(within(group).queryByLabelText("Why FALSE is wrong")).toBeNull();
    const question = readingGroups(await saveNow())[0]?.questions[0];
    expect(question).toMatchObject({ answers: ["FALSE"], whyNot: { TRUE: "No port is named." } });
  });

  it("offers YES, NO and NOT GIVEN for the writer's views, and removes a statement", async () => {
    show();
    const group = addGroup("yes_no_not_given");
    fireEvent.click(within(group).getByRole("radio", { name: "NOT GIVEN" }));
    type("Why YES is wrong", "The writer does not say.", group);
    expect(readingGroups(await saveNow())[0]?.questions[0]?.whyNot).toEqual({
      YES: "The writer does not say.",
    });
    fireEvent.click(within(group).getByRole("button", { name: "Remove question 1" }));
    expect(readingGroups(await saveNow())[0]?.questions).toEqual([]);
  });

  it("changes a group's Question Type, keeping the words and setting the answers again", async () => {
    show();
    const group = addGroup("true_false_not_given");
    type("The statement of question 1", "Kept words", group);
    fireEvent.click(within(group).getByRole("radio", { name: "TRUE" }));
    fireEvent.change(within(group).getByLabelText("Question Type"), {
      target: { value: "yes_no_not_given" },
    });
    const saved = readingGroups(await saveNow())[0];
    expect(saved?.type).toBe("yes_no_not_given");
    expect(saved?.questions[0]).toMatchObject({ prompt: "Kept words", answers: [] });
  });
});

describe("Matching Headings", () => {
  it("lists headings, matches each paragraph, and follows the numerals when one is removed", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Add a paragraph" }));
    const group = addGroup("matching_headings");
    ["Early days", "Trade", "Decline", "Today"].forEach((text, index) => {
      type(`Heading ${["i", "ii", "iii", "iv"][index] ?? ""}`, text, group);
    });
    fireEvent.change(within(group).getByLabelText("Paragraph"), { target: { value: "B" } });
    fireEvent.change(within(group).getByLabelText("The correct heading"), {
      target: { value: "iii" },
    });
    fireEvent.click(within(group).getByRole("button", { name: "Remove heading i" }));
    const saved = readingGroups(await saveNow())[0];
    expect(saved?.headings).toEqual(["Trade", "Decline", "Today"]);
    expect(saved?.questions[0]).toMatchObject({
      source: "B",
      prompt: "Paragraph B",
      answers: ["ii"],
    });
  });
});

describe("Sentence Completion", () => {
  it("keeps several accepted answers, refuses one twice, removes one, and saves the word limit", async () => {
    show();
    const group = addGroup("sentence_completion");
    type("The sentence of question 1", "The town was built near a ____.", group);
    const answer = within(group).getByLabelText("Another accepted answer for question 1");
    fireEvent.change(answer, { target: { value: "harbour" } });
    fireEvent.keyDown(answer, { key: "Enter" });
    fireEvent.change(answer, { target: { value: "(the) harbor" } });
    fireEvent.click(within(group).getByRole("button", { name: "Add an accepted answer" }));
    fireEvent.change(answer, { target: { value: "HARBOUR" } });
    fireEvent.keyDown(answer, { key: "Enter" });
    expect(within(group).getByText("That answer is already accepted.")).toBeInTheDocument();
    fireEvent.click(
      within(group).getByRole("button", { name: "Remove the accepted answer harbour" }),
    );
    fireEvent.change(within(group).getByLabelText("Word limit"), { target: { value: "3" } });
    const saved = readingGroups(await saveNow())[0];
    expect(saved?.wordLimit).toBe(3);
    expect(saved?.questions[0]?.answers).toEqual(["(the) harbor"]);
  });
});

describe("Summary Completion", () => {
  it("puts each new gap in the text with its number, shows it as Students see it, and removes it", async () => {
    show();
    const group = addGroup("summary_completion");
    type("The summary", "The town grew because of its", group);
    fireEvent.click(within(group).getByRole("button", { name: "Add a gap" }));
    fireEvent.click(within(group).getByRole("button", { name: "Add a gap" }));
    expect(within(group).getByLabelText("The summary")).toHaveValue(
      "The town grew because of its {1} {2}",
    );
    expect(within(group).getByText("As Students see it")).toBeInTheDocument();
    fireEvent.click(within(group).getByRole("button", { name: "Remove question 1" }));
    const saved = readingGroups(await saveNow())[0];
    expect(saved?.text).toBe("The town grew because of its {#1}");
    expect(saved?.questions).toHaveLength(1);
  });
});

describe("groups", () => {
  it("copies, moves and removes a group", async () => {
    show();
    addGroup("multiple_choice");
    addGroup("sentence_completion");
    const second = screen.getByRole("region", { name: /Sentence Completion/ });
    fireEvent.click(within(second).getByRole("button", { name: "Move this group up" }));
    fireEvent.click(
      within(
        screen.getAllByRole("region", { name: /Multiple Choice/ })[0] ?? document.body,
      ).getByRole("button", { name: "Copy this group" }),
    );
    expect(readingGroups(await saveNow()).map((group) => group.type)).toEqual([
      "sentence_completion",
      "multiple_choice",
      "multiple_choice",
    ]);
    fireEvent.click(
      within(screen.getByRole("region", { name: /Sentence Completion/ })).getByRole("button", {
        name: "Remove this group",
      }),
    );
    expect(readingGroups(await saveNow())).toHaveLength(2);
  });
});

describe("a whole Reading Test made in the form", () => {
  it("is a value the format accepts, as an import would be", async () => {
    show();
    type("Title", "Coastal towns");
    type("Title of the passage", "The coast");
    type("Paragraph A", "The town grew near a harbour.");
    const group = addGroup("sentence_completion");
    type("The sentence of question 1", "The town grew near a ____.", group);
    const answer = within(group).getByLabelText("Another accepted answer for question 1");
    fireEvent.change(answer, { target: { value: "harbour" } });
    fireEvent.keyDown(answer, { key: "Enter" });
    const saved = await saveNow();
    expect(checkWork(saved, new Set()).complete).toBe(true);
  });
});
