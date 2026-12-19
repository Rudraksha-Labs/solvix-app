import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import type { BankRow } from "@/modules/question-bank";

import { AddFile } from "./add-file";
import { BankFilters } from "./bank-filters";
import { BankList } from "./bank-list";
import { BankPages } from "./bank-pages";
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
  it("shows a Test's title as typed, its facts and its state in words, with no list of what is missing", () => {
    render(<BankList rows={[ROW]} />);
    expect(screen.queryByRole("heading", { name: "Reading" })).toBeNull();
    expect(within(screen.getByRole("listitem")).getByTitle("Express Mock")).toBeInTheDocument();
    const item = screen.getByRole("listitem");
    expect(within(item).getByTitle("Express Mock")).toBeInTheDocument();
    expect(within(item).getByRole("link", { name: "<b>Rooftop</b> gardens" })).toHaveAttribute(
      "href",
      `/admin/tests/${ID}`,
    );
    expect(item).toHaveTextContent("Draft");
    expect(item).toHaveTextContent("1 passage, 6 questions");
    expect(item).not.toHaveTextContent("Cannot be published yet");
  });

  it("lists the Tests in one list, each row marked with its Test Kind (owner, 8 December 2026)", () => {
    const rows: BankRow[] = [
      { ...ROW, id: "t-1", title: "Rooftop gardens" },
      { ...ROW, id: "t-4", title: "Coral reefs", kind: "module" },
    ];
    render(<BankList rows={rows} />);
    expect(screen.queryAllByRole("region")).toEqual([]);
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^Express MockRooftop gardens/),
      expect.stringMatching(/^Module MockCoral reefs/),
    ]);
  });

  it("says when nothing matches", () => {
    render(<BankList rows={[]} />);
    expect(screen.getByText("No Tests match these filters.")).toBeInTheDocument();
  });

  it("keeps the filters in the address: State and Test Kind as selects, from page one", () => {
    render(<BankFilters filter={{ module: "reading", page: 3 }} />);
    expect(screen.queryByRole("navigation", { name: "State" })).toBeNull();
    const state = screen.getByLabelText("State");
    expect(state).toHaveValue("");
    fireEvent.change(state, { target: { value: "draft" } });
    expect(router.push).toHaveBeenCalledWith("/admin/tests?state=draft&module=reading");
    fireEvent.change(screen.getByLabelText("Test Kind"), { target: { value: "module" } });
    expect(router.push).toHaveBeenCalledWith("/admin/tests?module=reading&kind=module");
  });

  it("puts the Module tabs and both selects on one row (owner, 8 December 2026)", () => {
    render(<BankFilters filter={{}} />);
    const row = screen.getByRole("navigation", { name: "Module" }).parentElement;
    if (!(row instanceof HTMLElement)) throw new Error("no row");
    expect(within(row).getByLabelText("State")).toBeInTheDocument();
    expect(within(row).getByLabelText("Test Kind")).toBeInTheDocument();
  });

  it("goes a page at a time, keeping the filters", () => {
    render(<BankPages filter={{ state: "draft" }} page={2} pages={3} />);
    const pages = within(screen.getByRole("navigation", { name: "Pages" }));
    expect(pages.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(pages.getByRole("link", { name: /Previous/ })).toHaveAttribute(
      "href",
      "/admin/tests?state=draft",
    );
    expect(pages.getByRole("link", { name: /Next/ })).toHaveAttribute(
      "href",
      "/admin/tests?state=draft&page=3",
    );
  });

  it("shows no page links when everything fits on one page", () => {
    render(<BankPages filter={{}} page={1} pages={1} />);
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
  });

  it("chooses the Module with tabs like the Tests page's, with no All, keeping the other filters (decision 185)", () => {
    render(
      <BankFilters filter={{ module: "reading", state: "draft", kind: "express", page: 2 }} />,
    );
    const tabs = within(screen.getByRole("navigation", { name: "Module" }));
    expect(
      tabs.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Reading", "/admin/tests?state=draft&module=reading&kind=express"],
      ["Listening", "/admin/tests?state=draft&module=listening&kind=express"],
      ["Writing", "/admin/tests?state=draft&module=writing&kind=express"],
      ["Speaking", "/admin/tests?state=draft&module=speaking&kind=express"],
    ]);
    expect(tabs.getByRole("link", { name: "Reading" })).toHaveAttribute("aria-current", "page");
    expect(tabs.queryByRole("link", { name: "All" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Module" })).toBeNull();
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

  it("sends one chosen .zip as it is, and nothing else (decision 207)", async () => {
    const zip = file("tests.zip", "PK");
    expect(await uploadOf([zip])).toMatchObject({
      name: "tests.zip",
      bytes: new Uint8Array([80, 75]),
    });
    expect(await uploadOf([file("test.json", "{}"), file("a.png")])).toBeNull();
    expect(await uploadOf([file("test.json", "{}")])).toBeNull();
    expect(await uploadOf([zip, file("more.zip", "PK")])).toBeNull();
  });

  it("refuses loose files and asks for a zip, sending nothing", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    render(<ImportForm />);
    fireEvent.change(screen.getByLabelText(/A \.zip of one Test folder/), {
      target: { files: [file("test.json", "{}"), file("a.png")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    await screen.findByText(/Choose one \.zip file/);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("asks for a file first, then shows the report", async () => {
    const fetched = vi.fn(() => Promise.resolve(Response.json({ report: REPORT })));
    vi.stubGlobal("fetch", fetched);
    render(<ImportForm />);
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByText(/Choose a \.zip/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/A \.zip of one Test folder/), {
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
    fireEvent.change(screen.getByLabelText(/A \.zip of one Test folder/), {
      target: { files: [file("t.zip")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    await screen.findByText(/larger than 10 MB/);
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
