import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import {
  addSection,
  blankListening,
  blankWork,
  changePartTimes,
  changeTop,
  workSchema,
  type Work,
} from "@/lib/test-form";

import { Chooser } from "./chooser";
import { TestForm, type FormStart } from "./test-form";

// Ticket 29 (stories 215, 219 to 224; prototype: Admin, Add a Test): starting a Test, Listening
// parts with an audio file or a checked YouTube link, Writing tasks with their picture and Model
// Answer, the outline, and leaving with changes not yet saved.

const forms = vi.hoisted(() => ({
  saveTestWorkAction: vi.fn(),
  checkLinkAction: vi.fn(),
  createTestAction: vi.fn(),
  chooseKindAction: vi.fn(),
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
const VIDEO = "dQw4w9WgXcQ";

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

async function saveNow(): Promise<Work> {
  const before = forms.saveTestWorkAction.mock.calls.length;
  fireEvent.click(screen.getAllByRole("button", { name: "Publish" })[0] ?? document.body);
  await waitFor(() => {
    expect(forms.saveTestWorkAction.mock.calls.length).toBeGreaterThan(before);
  });
  return lastSaved();
}

beforeEach(() => {
  Object.values(forms).forEach((action) => action.mockReset());
  forms.saveTestWorkAction.mockResolvedValue({
    ok: true,
    data: { ok: true, version: null, present: [], videos: {}, problems: ["A thing to fix"] },
  });
  router.push.mockReset();
  vi.unstubAllGlobals();
});

describe("starting a Test", () => {
  it("opens the form only once a Module and a Test Kind are chosen; Speaking comes later", () => {
    render(<Chooser />);
    const open = screen.getByRole("button", { name: "Open the form" });
    expect(open).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Speaking/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /Reading/ }));
    expect(screen.getByText(/3 passages and 40 questions/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Module Mock/ }));
    expect(
      screen.getByText("You are adding a Reading Module Mock. It starts as a Draft."),
    ).toBeInTheDocument();
    expect(open).toBeEnabled();
  });

  // Decision 204: Listening asks no Test Kind at the start.
  it("asks no Test Kind for Listening: it is chosen at the end of the form", () => {
    render(<Chooser />);
    fireEvent.click(screen.getByRole("radio", { name: /Listening/ }));
    expect(screen.queryByRole("radio", { name: /Express Mock/ })).toBeNull();
    expect(
      screen.getByText(/At the end you choose one Module Mock, or Express Mocks/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open the form" })).toBeEnabled();
  });
});

// Ticket 04 (decision 204; spec stories 22 to 30): the choice at the end of a Listening Test.
describe("choosing at the end of a Listening Test", () => {
  function twoParts(): Work {
    let work = changeTop(blankListening(), { title: "Around town" });
    work = changePartTimes(addSection(work), 0, { from: "0:00", to: "6:30" });
    return changePartTimes(work, 1, { from: "6:30", to: "13:10" });
  }

  it("says the Test Kind is chosen at the end, and how long each choice lasts", () => {
    show(twoParts());
    expect(screen.getAllByText("Listening · Test Kind chosen at the end").length).toBeGreaterThan(
      0,
    );
    const choice = screen.getByRole("group", { name: /How will it be used/ });
    expect(within(choice).getByRole("radio", { name: /One Module Mock/ })).toHaveAccessibleName(
      /15 minutes, with 30 seconds to check after each part/,
    );
    expect(
      within(choice).getByRole("radio", { name: /Express Mocks, one for each part/ }),
    ).toHaveAccessibleName(
      /"Around town \(Part 1\)", 7 minutes; "Around town \(Part 2\)", 8 minutes/,
    );
  });

  it("saves, then makes the Express Mocks and goes to the Question Bank", async () => {
    forms.chooseKindAction.mockResolvedValue({ ok: true, data: { ok: true, testIds: [ID, "x"] } });
    show(twoParts());
    fireEvent.click(screen.getByRole("radio", { name: /Express Mocks, one for each part/ }));
    fireEvent.click(screen.getByRole("button", { name: "Make them" }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith("/admin/tests?module=listening");
    });
    expect(forms.saveTestWorkAction).toHaveBeenCalled();
    const data: unknown = forms.chooseKindAction.mock.calls[0]?.[1];
    expect(data instanceof FormData ? [data.get("testId"), data.get("kind")] : null).toEqual([
      ID,
      "express",
    ]);
  });

  it("lists what is still missing when it cannot be made yet", async () => {
    forms.chooseKindAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "unfinished", problems: ["Part 2: no questions yet"] },
    });
    show(twoParts());
    fireEvent.click(screen.getByRole("radio", { name: /One Module Mock/ }));
    fireEvent.click(screen.getByRole("button", { name: "Make it" }));
    expect(await screen.findByText("Part 2: no questions yet")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("Listening", () => {
  it("checks a YouTube link and says what it found", async () => {
    forms.checkLinkAction.mockResolvedValue({
      ok: true,
      data: { ok: true, facts: { state: "plays", seconds: 245, listed: "unlisted" } },
    });
    show(blankWork("listening", "express"));
    fireEvent.change(screen.getByLabelText("YouTube link"), {
      target: { value: `https://youtu.be/${VIDEO}` },
    });
    expect(screen.getByText("The link has not been checked yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Check the link" }));
    expect(await screen.findByText("The video plays, 4:05 long, unlisted.")).toBeInTheDocument();
    const data: unknown = forms.checkLinkAction.mock.calls[0]?.[1];
    expect(data instanceof FormData ? data.get("videoId") : null).toBe(VIDEO);
    const saved = await saveNow();
    expect(saved.module === "listening" ? saved.recording : null).toMatchObject({
      source: "youtube",
      youtube: VIDEO,
    });
  });

  it("says a link that names no video is not one, and does not check it", () => {
    show(blankWork("listening", "express"));
    fireEvent.change(screen.getByLabelText("YouTube link"), {
      target: { value: "https://example.com/a" },
    });
    expect(screen.getByText("This is not a YouTube video link.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check the link" })).toBeDisabled();
  });

  it("takes an audio file instead, one for the whole Test", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json({ added: true, name: "listening-audio.mp3", url: "/files/a" }),
      );
    vi.stubGlobal("fetch", fetch);
    show(blankWork("listening", "express"));
    fireEvent.click(screen.getByRole("radio", { name: "An audio file" }));
    const file = new File(["sound"], "My Recording.MP3", { type: "audio/mpeg" });
    fireEvent.change(screen.getByLabelText("Audio file"), { target: { files: [file] } });
    expect(
      await screen.findByRole("button", { name: "Play the recording" }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      `/api/admin/uploads/tests/${ID}/form-files?name=listening-audio.mp3`,
    );
    const saved = await saveNow();
    expect(saved.module === "listening" ? saved.recording : null).toMatchObject({
      source: "audio",
      audio: "listening-audio.mp3",
    });
  });

  it("says why an upload was refused", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { added: false, problems: ["This is not an audio file."] },
            { status: 400 },
          ),
        ),
    );
    show(blankWork("listening", "express"));
    fireEvent.click(screen.getByRole("radio", { name: "An audio file" }));
    const file = new File(["text"], "notes.mp3", { type: "audio/mpeg" });
    fireEvent.change(screen.getByLabelText("Audio file"), { target: { files: [file] } });
    expect(await screen.findByText("This is not an audio file.")).toBeInTheDocument();
  });

  it("saves each part's times, shows the length they give, and has four parts as tabs", async () => {
    show(blankWork("listening", "module"));
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    expect(screen.queryByLabelText(/Length in minutes/)).not.toBeInTheDocument();
    expect(screen.getByText("Worked out once every part has its times.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Part 3/ }));
    expect(screen.getByRole("heading", { name: "Part 3" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "The recording" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Starts at"), { target: { value: "13:00" } });
    fireEvent.change(screen.getByLabelText("Ends at"), { target: { value: "20:30" } });
    const saved = await saveNow();
    expect(saved.module === "listening" ? saved.parts[2] : null).toMatchObject({
      from: "13:00",
      to: "20:30",
    });
  });

  it("asks when the answer is heard, as a time", () => {
    show(blankWork("listening", "express"));
    fireEvent.click(screen.getByRole("button", { name: "Add a question group" }));
    expect(screen.getByLabelText("When the answer to question 1 is heard")).toBeInTheDocument();
  });
});

describe("Writing", () => {
  it("counts the Model Answer's words against the minimum, and says it is shown only after", async () => {
    show(blankWork("writing", "module"));
    fireEvent.change(screen.getByLabelText("Task text"), {
      target: { value: "Describe the chart." },
    });
    fireEvent.change(screen.getByLabelText(/^Model Answer/), {
      target: { value: "The chart shows sales." },
    });
    expect(
      screen.getByText("4 words. Shorter than the 150 words Students are asked for."),
    ).toBeInTheDocument();
    expect(screen.getByText(/shown to Students only after the test/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Task 1: Task Achievement/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Task 2: Task Response/ })).toBeDisabled();
    const saved = await saveNow();
    expect(saved.module === "writing" ? saved.tasks[0] : null).toMatchObject({
      text: "Describe the chart.",
      modelAnswer: "The chart shows sales.",
      minWords: 150,
    });
  });

  it("shows Task 1's picture with a preview, and removes it", async () => {
    const work = blankWork("writing", "module");
    const withPicture: Work =
      work.module === "writing"
        ? {
            ...work,
            tasks: work.tasks.map((task, index) =>
              index === 0 ? { ...task, image: "task-1-picture.png" } : task,
            ),
          }
        : work;
    show(withPicture, { "task-1-picture.png": "/files/p" });
    expect(screen.getByRole("img", { name: "The picture for Task 1" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove the image" }));
    expect(
      screen.getByText("No image yet. An Academic Task 1 needs one; a letter does not."),
    ).toBeInTheDocument();
    const saved = await saveNow();
    expect(saved.module === "writing" ? saved.tasks[0]?.image : null).toBe("");
  });

  it("lets an Express Mock's one task be marked as Task 2", async () => {
    show(blankWork("writing", "express"));
    fireEvent.click(screen.getByRole("radio", { name: /Task 2: Task Response/ }));
    const saved = await saveNow();
    expect(saved.module === "writing" ? saved.tasks[0]?.task : null).toBe(2);
  });
});

describe("finding one's way and leaving", () => {
  it("goes to a passage from the outline", () => {
    show(blankWork("reading", "module"));
    const outline = screen.getAllByRole("navigation", { name: "Outline of the Test" })[0];
    fireEvent.click(within(outline ?? document.body).getByRole("button", { name: "Passage 3" }));
    expect(screen.getByRole("tab", { name: /Passage 3/ })).toHaveAttribute("aria-selected", "true");
  });

  it("opens the outline in a sheet from its button", () => {
    show(blankWork("reading", "express"));
    fireEvent.click(screen.getByRole("button", { name: "Outline" }));
    expect(screen.getByRole("dialog", { name: "Outline" })).toBeInTheDocument();
  });

  it("saves before going back to the Question Bank, and asks if it cannot", async () => {
    show(blankWork("reading", "express"));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Tides" } });
    fireEvent.click(screen.getByRole("link", { name: /Question Bank/ }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith("/admin/tests");
    });
    expect(lastSaved().title).toBe("Tides");
    forms.saveTestWorkAction.mockResolvedValue({ ok: false, error: { message: "x" } });
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal("confirm", confirm);
    router.push.mockReset();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Tides 2" } });
    fireEvent.click(screen.getByRole("link", { name: /Question Bank/ }));
    await waitFor(() => {
      expect(confirm).toHaveBeenCalled();
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("saves before opening the preview", async () => {
    show(blankWork("reading", "express"));
    fireEvent.click(screen.getAllByRole("button", { name: "Preview" })[0] ?? document.body);
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith(`/admin/tests/${ID}/preview`);
    });
  });
});
