import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { listZip } from "@/lib/zip/server";
import type { BankRow } from "@/modules/question-bank";

import { AddFile } from "./add-file";
import { BankFilters } from "./bank-filters";
import { BankList } from "./bank-list";
import { ImportForm } from "./import-form";
import { ImportReportView } from "./import-report";
import { uploadOf, type ShownReport } from "./send-import";

// Ticket 17 (stories 209 to 214; prototype: Admin, Question Bank and Import a Test): the list
// shows each Test's facts, state as a word and a shape, and why it cannot be published; the
// filters live in the address; an import shows every Test's outcome as plain text.

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const ROW: BankRow = {
  id: ID,
  title: "<b>Rooftop</b> gardens",
  module: "reading",
  kind: "express",
  state: "draft",
  size: "1 passage, 6 questions",
  problems: ["a", "b", "c", "d", "e"],
  timesTaken: 0,
  recording: null,
};

const REPORT: ShownReport = {
  importId: ID,
  refusedWhole: null,
  fileProblems: ["notes.docx: not a file a Test may hold"],
  tests: [
    {
      folder: "listening-express-joining-the-library",
      title: "Joining the library",
      outcome: "draft",
      testId: ID,
      module: "listening",
      kind: "express",
      problems: [],
      reasons: ["library.mp3 is missing"],
      notes: [],
    },
    {
      folder: "broken",
      title: null,
      outcome: "refused",
      testId: null,
      module: null,
      kind: null,
      problems: ["Question 3: <script>x</script> is not an accepted answer"],
      reasons: [],
      notes: [],
    },
  ],
};

beforeEach(() => {
  router.push.mockReset();
  router.refresh.mockReset();
  vi.unstubAllGlobals();
});

describe("the Question Bank list (stories 209 and 210)", () => {
  it("shows a Test's title as typed, its facts, its state in words and why it waits", () => {
    render(<BankList rows={[ROW]} />);
    expect(screen.getByRole("region", { name: "Reading, 1 Test" })).toBeVisible();
    const item = screen.getByRole("listitem");
    expect(within(item).getByRole("link", { name: "<b>Rooftop</b> gardens" })).toHaveAttribute(
      "href",
      `/admin/tests/${ID}`,
    );
    expect(item).toHaveTextContent("Express Mock");
    expect(item).toHaveTextContent("Draft");
    expect(item).toHaveTextContent("1 passage, 6 questions");
    expect(item).toHaveTextContent("Cannot be published yet: a; b; c; d; and 1 more.");
  });

  it("puts each Module's Tests in a box of its own, Writing, Reading, Listening, Speaking", () => {
    const rows: BankRow[] = [
      { ...ROW, id: "t-1", title: "Rooftop gardens" },
      { ...ROW, id: "t-2", title: "The library tour", module: "listening" },
      { ...ROW, id: "t-3", title: "Cities and cars", module: "writing" },
      { ...ROW, id: "t-4", title: "Coral reefs" },
    ];
    render(<BankList rows={rows} />);
    const boxes = screen.getAllByRole("region");
    expect(boxes.map((box) => box.getAttribute("aria-label"))).toEqual([
      "Writing, 1 Test",
      "Reading, 2 Tests",
      "Listening, 1 Test",
    ]);
    const reading = within(boxes[1] ?? document.body).getAllByRole("link", { name: /\w/ });
    expect(reading.map((link) => link.textContent)).toEqual(["Rooftop gardens", "Coral reefs"]);
  });

  it("says when nothing matches", () => {
    render(<BankList rows={[]} />);
    expect(screen.getByText("No Tests match these filters.")).toBeInTheDocument();
  });

  it("keeps the filters in the address", () => {
    render(<BankFilters filter={{ module: "reading" }} />);
    expect(screen.getByRole("link", { name: "Draft" })).toHaveAttribute(
      "href",
      "/admin/tests?state=draft&module=reading",
    );
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
    fireEvent.change(screen.getByLabelText("Test Kind"), { target: { value: "module" } });
    expect(router.push).toHaveBeenCalledWith("/admin/tests?module=reading&kind=module");
    fireEvent.change(screen.getByLabelText("Module"), { target: { value: "" } });
    expect(router.push).toHaveBeenLastCalledWith("/admin/tests");
  });
});

describe("an import's report (story 212)", () => {
  it("lists every Test's outcome and every problem as plain text, with the place in bold", () => {
    const { container } = render(<ImportReportView report={REPORT} />);
    expect(screen.getByRole("heading", { name: "0 Tests accepted, 1 as a Draft, 1 refused" }));
    expect(screen.getByRole("link", { name: "Open the Draft" })).toHaveAttribute(
      "href",
      `/admin/tests/${ID}`,
    );
    expect(screen.getByText("Question 3").tagName).toBe("B");
    expect(container).toHaveTextContent("<script>x</script> is not an accepted answer");
    expect(container.querySelector("script")).toBeNull();
    expect(container).toHaveTextContent("notes.docx: not a file a Test may hold");
    expect(container).toHaveTextContent("library.mp3 is missing");
  });

  it("says when the whole upload was refused", () => {
    render(
      <ImportReportView
        report={{ ...REPORT, refusedWhole: "this is not a readable zip file", tests: [] }}
      />,
    );
    expect(
      screen.getByText(/this is not a readable zip file\. Nothing was added/),
    ).toBeInTheDocument();
  });
});

describe("choosing what to import (story 211)", () => {
  // jsdom's File cannot give its bytes; a browser's can.
  const file = (name: string, text = "x") =>
    Object.assign(new File([text], name), {
      arrayBuffer: () => Promise.resolve(new TextEncoder().encode(text).buffer),
    });

  it("sends a chosen .zip as it is, and zips the files of one folder", async () => {
    const zip = file("tests.zip", "PK");
    expect(await uploadOf([zip])).toMatchObject({
      name: "tests.zip",
      bytes: new Uint8Array([80, 75]),
    });
    const folder = await uploadOf([file("test.json", "{}"), file("a.png")]);
    const listed = listZip(folder.bytes, { maxFiles: 10, maxUnpacked: 1000 });
    expect(listed.ok ? listed.entries.map((entry) => entry.name) : []).toEqual([
      "test.json",
      "a.png",
    ]);
  });

  it("asks for a file first, then shows the report", async () => {
    const fetched = vi.fn(() => Promise.resolve(Response.json({ report: REPORT })));
    vi.stubGlobal("fetch", fetched);
    render(<ImportForm />);
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByText(/Choose a \.zip/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/A \.zip, or the files/), {
      target: { files: [file("tests.zip", "PK")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    await screen.findByRole("heading", { name: /1 as a Draft/ });
    expect(fetched).toHaveBeenCalledWith(
      "/api/admin/uploads/tests?name=tests.zip",
      expect.objectContaining({ method: "POST" }),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it("says when the upload is too large or fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("", { status: 413 }))),
    );
    render(<ImportForm />);
    fireEvent.change(screen.getByLabelText(/A \.zip, or the files/), {
      target: { files: [file("t.zip")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    await screen.findByText(/larger than 200 MB/);
  });
});

describe("adding a missing file (story 213)", () => {
  it("sends the file under the name the Test uses and shows why one is refused", async () => {
    const fetched = vi.fn(() =>
      Promise.resolve(
        Response.json(
          { added: false, problems: ["library.mp3: is not really a MP3 file"] },
          { status: 400 },
        ),
      ),
    );
    vi.stubGlobal("fetch", fetched);
    render(<AddFile testId={ID} name="library.mp3" kind="audio" />);
    const input = screen.getByLabelText("Add library.mp3");
    expect(input).toHaveAttribute("accept", ".mp3,.m4a");
    fireEvent.change(input, {
      target: { files: [new File(["x"], "mine.mp3", { type: "audio/mpeg" })] },
    });
    await screen.findByText("library.mp3: is not really a MP3 file");
    expect(fetched).toHaveBeenCalledWith(
      `/api/admin/uploads/tests/${ID}/files?name=library.mp3`,
      expect.objectContaining({ method: "POST" }),
    );
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("refreshes the page once the file is added", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json({ added: true }))),
    );
    render(<AddFile testId={ID} name="chart.png" kind="image" />);
    fireEvent.change(screen.getByLabelText("Add chart.png"), {
      target: { files: [new File(["x"], "c.png")] },
    });
    await waitFor(() => {
      expect(router.refresh).toHaveBeenCalled();
    });
  });
});
