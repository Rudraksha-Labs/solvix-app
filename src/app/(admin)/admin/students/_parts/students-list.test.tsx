import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Link from "next/link";

import { ToastProvider } from "@/components/toast/toast";
import type { StudentsQuery } from "@/lib/forms/students";

import { DownloadStudentsCsv } from "./download-csv";
import type { StudentRowShown } from "./list-words";
import { StudentsFilters } from "./students-filters";
import { Pager, StudentsTable } from "./students-table";

// Ticket 40 (stories 182, 183 and 192; prototype: Admin, Students): the list in words, the search
// and filters as part of the address, the pages, and the CSV download.

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const actions = vi.hoisted(() => ({ studentsCsvAction: vi.fn() }));
vi.mock("../actions", () => actions);

const HIMAL = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const NOW = new Date("2026-12-05T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const QUERY: StudentsQuery = { q: "", tier: "all", consultancy: "all", page: 1 };

const ROW: StudentRowShown = {
  id: "s-1",
  name: "Kabita Magar",
  email: "kabita@example.com",
  joinedAt: new Date("2026-11-02T06:00:00Z"),
  active: true,
  tier: { name: "Plus", rank: 1, trial: true },
  endsAt: new Date(NOW.getTime() + 2 * DAY),
  link: { consultancyId: HIMAL, consultancy: "Himal Education", state: "waiting" },
  attempts: 3,
};

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  actions.studentsCsvAction.mockReset();
});

describe("the list (story 182)", () => {
  it("says the Tier (a Trial as the Trial badge alone), the link, the joined date and the account in words", () => {
    const paying = {
      ...ROW,
      id: "s-2",
      name: "Ram Thapa",
      active: false,
      tier: { name: "Max", rank: 2, trial: false },
      link: null,
    } as const;
    render(<StudentsTable rows={[ROW, paying]} empty="None" />);
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      ...["Name", "Email", "Tier", "Premium ends", "Consultancy Link", "Joined", "Account"],
    ]);
    const [first, second] = screen.getAllByRole("row").slice(1);
    if (first === undefined || second === undefined) throw new Error("rows missing");
    expect(within(first).getByRole("link", { name: "Kabita Magar" })).toHaveAttribute(
      "href",
      "/admin/students/s-1",
    );
    expect(first).toHaveTextContent("Trial");
    expect(first).not.toHaveTextContent("days left");
    expect(within(first).getByText(ROW.email)).toHaveAttribute("title", ROW.email);
    expect(within(first).getByLabelText("Waiting for approval")).toHaveTextContent("Waiting");
    expect(first).toHaveTextContent("Himal Education");
    expect(first).toHaveTextContent("2 Nov 2026");
    expect(first).toHaveTextContent("Active");
    // A Trial is not a Premium Period (prototype: "None").
    expect(within(first).getByText("None")).toBeInTheDocument();
    expect(second).toHaveTextContent("7 Dec 2026");
    expect(second).toHaveTextContent("Deactivated");
    expect(second).toHaveTextContent("None");
  });

  it("says when nobody matches", () => {
    render(<StudentsTable rows={[]} empty="No Students match." />);
    expect(screen.getByText("No Students match.")).toBeInTheDocument();
  });

  it("pages through, keeping the filters", () => {
    render(<Pager query={{ ...QUERY, tier: "trial" }} page={2} pages={3} />);
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/admin/students?tier=trial",
    );
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/admin/students?tier=trial&page=3",
    );
  });
});

describe("the search and filters (story 183)", () => {
  const filters = (query: StudentsQuery = QUERY) =>
    render(
      <StudentsFilters
        query={query}
        tierNames={["Basic", "Plus", "Max"]}
        consultancies={[{ id: HIMAL, name: "Himal Education" }]}
      />,
    );

  it("offers the Tiers by name from Settings, a Trial, and every Consultancy", () => {
    filters();
    const tier = screen.getByLabelText("Tier");
    expect(
      within(tier)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["All Tiers", "Basic", "Plus", "Max", "With Premium", "On a Trial"]);
    fireEvent.change(tier, { target: { value: "trial" } });
    expect(router.push).toHaveBeenCalledWith("/admin/students?tier=trial");
    fireEvent.change(screen.getByLabelText("Consultancy"), { target: { value: HIMAL } });
    expect(router.push).toHaveBeenLastCalledWith(`/admin/students?consultancy=${HIMAL}`);
  });

  it("searches after a short pause in typing, back to the first page", () => {
    vi.useFakeTimers();
    try {
      filters({ ...QUERY, tier: "1", page: 3 });
      fireEvent.change(screen.getByLabelText("Search by name or email"), {
        target: { value: "kab" },
      });
      expect(router.replace).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(router.replace).toHaveBeenCalledWith("/admin/students?q=kab&tier=1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops a search still waiting when a link is followed, so the page left is not shown again", () => {
    vi.useFakeTimers();
    try {
      render(
        <>
          <StudentsFilters query={QUERY} tierNames={["Basic", "Plus", "Max"]} consultancies={[]} />
          <Link href="/admin/students/s-1">Kabita Magar</Link>
        </>,
      );
      fireEvent.change(screen.getByLabelText("Search by name or email"), {
        target: { value: "kab" },
      });
      fireEvent.click(screen.getByRole("link", { name: "Kabita Magar" }));
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(router.replace).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the address's search when it changes from elsewhere, such as Clear filters", () => {
    const { rerender } = filters({ ...QUERY, q: "kab" });
    const props = { tierNames: ["Basic", "Plus", "Max"] as const, consultancies: [] };
    rerender(<StudentsFilters query={QUERY} {...props} />);
    expect(screen.getByLabelText("Search by name or email")).toHaveValue("");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("sends the search at once with Enter", () => {
    filters();
    const box = screen.getByLabelText("Search by name or email");
    fireEvent.change(box, { target: { value: " sita " } });
    fireEvent.submit(box);
    expect(router.push).toHaveBeenCalledWith("/admin/students?q=sita");
  });
});

describe("the CSV (story 192)", () => {
  it("asks the server with the filters shown and says what was downloaded", async () => {
    actions.studentsCsvAction.mockResolvedValue({
      ok: true,
      data: { ok: true, fileName: "solvix-students.csv", csv: "x", count: 3 },
    });
    const url = vi.fn(() => "blob:students");
    Object.assign(URL, { createObjectURL: url, revokeObjectURL: vi.fn() });
    render(
      <ToastProvider>
        <DownloadStudentsCsv query={{ ...QUERY, q: "sita", consultancy: "none" }} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(await screen.findByText("solvix-students.csv downloaded: 3 Students.")).toBeVisible();
    const sent: unknown = actions.studentsCsvAction.mock.calls[0]?.[1];
    expect(sent instanceof FormData ? Object.fromEntries(sent.entries()) : null).toEqual({
      q: "sita",
      consultancy: "none",
    });
  });

  it("says when it could not be made", async () => {
    actions.studentsCsvAction.mockResolvedValue({ ok: true, data: { problem: "not-found" } });
    render(
      <ToastProvider>
        <DownloadStudentsCsv query={QUERY} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/went wrong/i);
    });
  });
});
