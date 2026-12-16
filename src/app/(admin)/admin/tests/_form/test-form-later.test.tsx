import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import { blankWork, workSchema, type Work, type WorkGroup } from "@/lib/test-form";

import { TestForm, type FormStart } from "./test-form";

// Tickets 05 to 08 (decision 204): the Question Types brought forward are made in the form. A
// Multiple Choice group picks two or three options; a gap group has a word list; a table and a
// flow chart take their gaps in their cells and steps; a map has its picture and its letters.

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

const listening = (): Work => blankWork("listening", "express");

describe("the Question Types brought forward", () => {
  it("offers the table, the flow chart and the map in Listening", () => {
    show(listening());
    expect(offered()).toEqual(
      expect.arrayContaining(["Table Completion", "Flow-chart Completion", "Map Labelling"]),
    );
  });
});

describe("choose two", () => {
  it("marks two correct options, and numbers the next question after both", async () => {
    show(listening());
    const group = addGroup("multiple_choice");
    fireEvent.change(within(group).getByLabelText("Each question picks"), {
      target: { value: "2" },
    });
    expect(within(group).getByText("Options. Mark the 2 correct ones.")).toBeInTheDocument();
    const boxes = within(group).getAllByRole("checkbox", { name: /Option [A-C] is correct/ });
    boxes.forEach((box) => fireEvent.click(box));
    fireEvent.click(within(group).getByRole("button", { name: "Add a question" }));
    expect(within(group).getByRole("heading", { name: "Questions 1 to 4" })).toBeInTheDocument();
    const saved = firstGroup(await saveNow());
    expect(saved?.choose).toBe(2);
    expect(saved?.questions[0]?.answers).toEqual(["A", "B"]);
  });
});

describe("a word list", () => {
  it("is added to a sentence group, and each answer then becomes a letter", async () => {
    show(listening());
    const group = addGroup("sentence_completion");
    fireEvent.click(within(group).getByRole("button", { name: "Add a word" }));
    fireEvent.click(within(group).getByRole("button", { name: "Add a word" }));
    type("Word A", "bank", group);
    type("Word B", "post office", group);
    fireEvent.change(within(group).getByLabelText("The correct letter"), {
      target: { value: "B" },
    });
    const saved = firstGroup(await saveNow());
    expect(saved?.wordList).toEqual(["bank", "post office"]);
    expect(saved?.questions[0]?.answers).toEqual(["B"]);
  });
});

describe("a table", () => {
  it("takes its gaps in its cells, numbered as the Test numbers them, and grows", async () => {
    show(listening());
    const group = addGroup("table_completion");
    type("Column 1 title", "Room", group);
    type("Row 1, column 1", "Kitchen", group);
    fireEvent.click(within(group).getByRole("button", { name: "Add a gap" }));
    expect(within(group).getByLabelText("Row 1, column 2")).toHaveValue("{1}");
    type("Row 1, column 2", "£{1} a week", group);
    fireEvent.click(within(group).getByRole("button", { name: "Add a row" }));
    fireEvent.click(within(group).getByRole("button", { name: "Add a column" }));
    const saved = firstGroup(await saveNow());
    expect(saved?.table).toEqual({
      head: ["Room", "", ""],
      rows: [
        ["Kitchen", "£{#1} a week", ""],
        ["", "", ""],
      ],
    });
  });
});

describe("a flow chart", () => {
  it("takes its gaps in its steps, and a step is added and removed", async () => {
    show(listening());
    const group = addGroup("flow_chart_completion");
    type("Step 1", "Fill in the form", group);
    fireEvent.click(within(group).getByRole("button", { name: "Add a gap" }));
    expect(within(group).getByLabelText("Step 2")).toHaveValue("{1}");
    fireEvent.click(within(group).getByRole("button", { name: "Add a step" }));
    fireEvent.click(within(group).getByRole("button", { name: "Remove step 3" }));
    expect(firstGroup(await saveNow())?.steps).toEqual(["Fill in the form", "{#1}"]);
  });
});

describe("a map", () => {
  it("uploads the map under the part's name, and each answer is one of its letters", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ added: true, name: "part-1-map.png", url: "/files/m" }));
    vi.stubGlobal("fetch", fetch);
    show(listening());
    const group = addGroup("map_labelling");
    const file = new File(["picture"], "Town.png", { type: "image/png" });
    fireEvent.change(within(group).getByLabelText("The map"), { target: { files: [file] } });
    expect(await within(group).findByRole("img", { name: "The map to label" })).toBeVisible();
    type("The place of question 1", "Library", group);
    fireEvent.change(within(group).getByLabelText("The correct letter"), {
      target: { value: "D" },
    });
    const saved = firstGroup(await saveNow());
    expect(saved).toMatchObject({ image: "part-1-map.png", optionsReusable: false });
    expect(saved?.questions[0]).toMatchObject({ prompt: "Library", answers: ["D"] });
  });
});
