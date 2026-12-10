import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import {
  blankWork,
  checkWork,
  fromTestFile,
  sameValue,
  toTestFile,
  workSchema,
  type Work,
  type WorkGroup,
} from "@/lib/test-form";
import { checkTest, type TestFile } from "@/lib/test-format";

import { TestForm, type FormStart } from "./test-form";

// Ticket 10 (stories 81 and 82; prototype: Admin, Add a Test): groups of Matching Information,
// Matching Features with its list, Short Answer and Diagram Label Completion with its picture are
// added, edited and removed in the form, `whyNot` by letter included; an imported Test using them
// opens in the form and is saved unchanged.

const forms = vi.hoisted(() => ({
  saveTestWorkAction: vi.fn(),
  checkLinkAction: vi.fn(),
  createTestAction: vi.fn(),
}));
vi.mock("../form-actions", () => forms);
vi.mock("../actions", () => ({
  publishTestAction: vi.fn(),
  hideTestAction: vi.fn(),
  copyTestAction: vi.fn(),
  deleteTestAction: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";

function show(work: Work, files: Readonly<Record<string, string | null>> = {}): void {
  const start: FormStart = {
    ...{ id: ID, state: "draft", timesTaken: 0, work, files },
    ...{ present: [], videos: {}, problems: [], version: null },
  };
  render(
    <ToastProvider>
      <TestForm start={start} />
    </ToastProvider>,
  );
}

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

function firstGroup(work: Work): WorkGroup | undefined {
  if (work.module === "reading") return work.passages[0]?.groups[0];
  return work.module === "listening" ? work.parts[0]?.groups[0] : undefined;
}

function type(label: string | RegExp, text: string, place: HTMLElement = document.body): void {
  fireEvent.change(within(place).getByLabelText(label), { target: { value: text } });
}

function addGroup(name: string): HTMLElement {
  fireEvent.change(screen.getByLabelText("Question Type of the new group"), {
    target: { value: name },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add a question group" }));
  const group = screen
    .getAllByRole("region")
    .filter((item) => item.tagName === "SECTION")
    .at(-1);
  if (group === undefined) throw new Error("No group was added.");
  return group;
}

function offered(): readonly string[] {
  const select = screen.getByLabelText("Question Type of the new group");
  return within(select)
    .getAllByRole("option")
    .map((option) => option.textContent);
}

beforeEach(() => {
  Object.values(forms).forEach((action) => action.mockReset());
  forms.saveTestWorkAction.mockResolvedValue({
    ok: true,
    data: { ok: true, version: null, present: [], videos: {}, problems: ["A thing to fix"] },
  });
  router.push.mockReset();
});

describe("the Question Types offered", () => {
  it("offers the four types in Reading, and all but Matching Information in Listening", () => {
    show(blankWork("reading", "express"));
    const four = [
      "Matching Information",
      "Matching Features",
      "Diagram Label Completion",
      "Short Answer",
    ];
    expect(offered()).toEqual(expect.arrayContaining(four));
    document.body.innerHTML = "";
    show(blankWork("listening", "express"));
    expect(offered()).toEqual(expect.arrayContaining(four.slice(1)));
    expect(offered()).not.toContain("Matching Information");
  });
});

describe("Matching Information", () => {
  it("answers with a paragraph's letter, says why another is wrong, and uses each letter once", async () => {
    show(blankWork("reading", "express"));
    fireEvent.click(screen.getByRole("button", { name: "Add a paragraph" }));
    const group = addGroup("matching_information");
    type("The information of question 1", "why the old cars went", group);
    expect(within(group).getByRole("option", { name: "Paragraph B" })).toBeInTheDocument();
    fireEvent.change(within(group).getByLabelText("The correct letter"), {
      target: { value: "B" },
    });
    type("Why A is wrong", "A is about the new cars.", group);
    expect(within(group).queryByLabelText("Why B is wrong")).toBeNull();
    fireEvent.click(within(group).getByRole("radio", { name: "Each letter once" }));
    expect(firstGroup(await saveNow())).toMatchObject({
      type: "matching_information",
      optionsReusable: false,
      questions: [{ answers: ["B"], whyNot: { A: "A is about the new cars." } }],
    });
  });
});

describe("Matching Features", () => {
  it("keeps its list, lets an item be added and removed, and the answer follows its letter", async () => {
    show(blankWork("reading", "express"));
    const group = addGroup("matching_features");
    ["Dr Weber", "Prof. Menon", "Dr Hart"].forEach((name, index) => {
      type(`Item ${["A", "B", "C"][index] ?? ""} of the list`, name, group);
    });
    expect(within(group).getByRole("button", { name: "Remove item A of the list" })).toBeDisabled();
    fireEvent.click(within(group).getByRole("button", { name: "Add an item" }));
    type("Item D of the list", "Dr Lund", group);
    type("The statement of question 1", "Rhythm helps memory.", group);
    fireEvent.change(within(group).getByLabelText("The correct letter"), {
      target: { value: "D" },
    });
    type("Why C is wrong", "Dr Hart studied melody.", group);
    fireEvent.click(within(group).getByRole("button", { name: "Remove item A of the list" }));
    expect(firstGroup(await saveNow())).toMatchObject({
      options: ["Prof. Menon", "Dr Hart", "Dr Lund"],
      optionsReusable: true,
      questions: [{ answers: ["C"], whyNot: { B: "Dr Hart studied melody." } }],
    });
  });
});

describe("Short Answer", () => {
  it("has a question, a word limit and accepted answers, and is removed", async () => {
    show(blankWork("listening", "express"));
    const group = addGroup("short_answer");
    expect(within(group).getByLabelText("Word limit")).toHaveValue("3");
    type("The question of question 1", "What is still too high?", group);
    type("Another accepted answer for question 1", "ticket prices", group);
    fireEvent.click(within(group).getByRole("button", { name: "Add an accepted answer" }));
    fireEvent.change(within(group).getByLabelText("Word limit"), { target: { value: "2" } });
    expect(firstGroup(await saveNow())).toMatchObject({
      type: "short_answer",
      wordLimit: 2,
      questions: [{ prompt: "What is still too high?", answers: ["ticket prices"] }],
    });
    fireEvent.click(within(group).getByRole("button", { name: "Remove this group" }));
    expect(firstGroup(await saveNow())).toBeUndefined();
  });
});

describe("Diagram Label Completion", () => {
  it("uploads the diagram under the passage's name, shows it, and removes it", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json({ added: true, name: "passage-1-diagram.png", url: "/files/d" }),
      );
    vi.stubGlobal("fetch", fetch);
    show(blankWork("reading", "express"));
    const group = addGroup("diagram_label_completion");
    expect(within(group).getByLabelText("The label of question 1")).toHaveAttribute(
      "placeholder",
      "Label 1",
    );
    const file = new File(["picture"], "My Diagram.PNG", { type: "image/png" });
    fireEvent.change(within(group).getByLabelText("The diagram"), { target: { files: [file] } });
    expect(await within(group).findByRole("img", { name: "The diagram to label" })).toBeVisible();
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      `/api/admin/uploads/tests/${ID}/form-files?name=passage-1-diagram.png`,
    );
    expect(firstGroup(await saveNow())).toMatchObject({ image: "passage-1-diagram.png" });
    fireEvent.click(within(group).getByRole("button", { name: "Remove the diagram" }));
    expect(within(group).getByText(/No diagram yet/)).toBeInTheDocument();
    expect(firstGroup(await saveNow())?.image).toBe("");
  });

  it("gives a second diagram in the passage a name of its own", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ added: false, problems: ["No."] }));
    vi.stubGlobal("fetch", fetch);
    show(blankWork("reading", "express"), { "passage-1-diagram.png": "/files/d" });
    const group = addGroup("diagram_label_completion");
    const file = new File(["picture"], "d.png", { type: "image/png" });
    fireEvent.change(within(group).getByLabelText("The diagram"), { target: { files: [file] } });
    expect(await within(group).findByText("No.")).toBeInTheDocument();
    expect(String(fetch.mock.calls[0]?.[0])).toContain("name=passage-1-diagram-2.png");
  });
});

/** A Reading Express Test with a group of each of the four types, as an import gives it. */
function imported(): TestFile {
  const questions = (from: number, extra: Readonly<Record<string, unknown>> = {}) => [
    { number: from, prompt: `Question ${String(from)}`, answers: ["B"], source: "A", ...extra },
  ];
  const checked = checkTest({
    ...{ format: 2, module: "reading", kind: "express", title: "Night trains", minutes: 12 },
    reading: {
      passages: [
        {
          title: "Night trains",
          paragraphs: ["A", "B", "C"].map((letter) => ({ letter, text: `Text ${letter}.` })),
          groups: [
            {
              ...{ type: "matching_information", instruction: "Which paragraph?" },
              ...{ optionsReusable: true, questions: questions(1, { whyNot: { C: "Not C." } }) },
            },
            {
              ...{ type: "matching_features", instruction: "Match each statement." },
              options: ["A", "B", "C"].map((id) => ({ id, text: `Person ${id}` })),
              questions: questions(2, { whyNot: { A: "Not A." } }),
            },
            { type: "short_answer", instruction: "Answer.", wordLimit: 2, questions: questions(3) },
            {
              ...{ type: "diagram_label_completion", instruction: "Label it.", wordLimit: 1 },
              ...{ image: "passage-1-diagram.png", questions: questions(4) },
            },
          ],
        },
      ],
    },
  });
  if (!checked.ok) throw new Error(checked.problems.join("\n"));
  return checked.test;
}

describe("an imported Test using the four types", () => {
  it("opens in the form and is saved unchanged, a value the format accepts", async () => {
    const test = imported();
    const work = fromTestFile(test);
    if (work === null) throw new Error("The form did not open the Test.");
    show(work, { "passage-1-diagram.png": "/files/d" });
    expect(screen.getByRole("img", { name: "The diagram to label" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "A: Person A" })).toBeInTheDocument();
    const saved = await saveNow();
    expect(sameValue(toTestFile(saved), test)).toBe(true);
    expect(checkWork(saved, new Set(["passage-1-diagram.png"]))).toMatchObject({
      complete: true,
      problems: [],
    });
  });
});
