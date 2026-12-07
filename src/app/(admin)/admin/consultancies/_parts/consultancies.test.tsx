import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import type { ConsultancyDetail, ConsultancyListItem } from "@/modules/consultancies";

import { AddConsultancyButton } from "./add-dialog";
import { ConsultancyList, type ConsultancyRow } from "./consultancy-list";
import { ConsultancyCards } from "./details-form";
import { StudentsCard } from "./students-card";

// Ticket 13 (stories 193 to 198; prototype: Admin, Consultancies): the add dialog suggests a code
// from the name until the Admin types their own and checks the form before sending; the list
// shows each code with a copy button and its switch in words; a used code cannot be changed.

const actions = vi.hoisted(() => ({
  addConsultancyAction: vi.fn(),
  editConsultancyAction: vi.fn(),
  switchCodeAction: vi.fn(),
  studentsCsvAction: vi.fn(),
}));
vi.mock("../actions", () => actions);

const ID = "0b9f8a3c-2f4e-4c55-9a1d-7d2e3f4a5b6c";
const ITEM: ConsultancyListItem = {
  id: ID,
  name: "Himal Education",
  contactPerson: "Ram Thapa",
  phone: "+977 9801234567",
  partnerCode: "HIMAL26",
  codeActive: true,
  studentsJoined: 3,
};
const ROW: ConsultancyRow = { ...ITEM, waiting: 1, onTrial: 2, paying: 0 };
const DETAIL: ConsultancyDetail = {
  ...ITEM,
  email: "ram@himal.example",
  note: "Met at the fair",
  codeUsed: false,
};

function inToasts(node: React.ReactNode) {
  return render(<ToastProvider>{node}</ToastProvider>);
}

function openAdd(): HTMLElement {
  inToasts(<AddConsultancyButton />);
  fireEvent.click(screen.getByRole("button", { name: "Add a Consultancy" }));
  return screen.getByRole("dialog", { name: "Add a Consultancy" });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T06:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("adding a Consultancy (stories 193 and 194)", () => {
  it("suggests a code from the name until the Admin types their own, and suggests again", () => {
    const dialog = openAdd();
    const code = within(dialog).getByLabelText("Partner Code");
    expect(dialog).toHaveTextContent("A code is suggested when you type the name.");
    fireEvent.change(within(dialog).getByLabelText("Name"), {
      target: { value: "Lakeview Study Abroad" },
    });
    expect(code).toHaveValue("LAKEVIEW26");
    fireEvent.change(code, { target: { value: "LAKE2026" } });
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Lakeview" } });
    expect(code).toHaveValue("LAKE2026");
    expect(dialog).toHaveTextContent("Your own code.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Suggest" }));
    expect(code).toHaveValue("LAKEVIEW26");
  });

  it("marks what is missing and sends nothing", () => {
    const dialog = openAdd();
    fireEvent.click(screen.getByRole("button", { name: "Add the Consultancy" }));
    expect(within(dialog).getByText("Give the Consultancy's name.")).toBeVisible();
    expect(within(dialog).getByText("Give a contact person.")).toBeVisible();
    expect(actions.addConsultancyAction).not.toHaveBeenCalled();
  });

  it("sends a complete form, then closes and says it was added", async () => {
    actions.addConsultancyAction.mockResolvedValue({
      ok: true,
      data: { ok: true, consultancy: { id: ID, name: "Himal", partnerCode: "HIMAL26" } },
    });
    const dialog = openAdd();
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Himal" } });
    fireEvent.change(within(dialog).getByLabelText("Contact person"), {
      target: { value: "Ram Thapa" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add the Consultancy" }));
    expect(await screen.findByText("Himal added. Its Partner Code HIMAL26 is on.")).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("keeps the dialog open, with the reason and what was typed, when the code is taken", async () => {
    actions.addConsultancyAction.mockResolvedValue({
      ok: true,
      data: { ok: false, reason: "code-taken" },
    });
    const dialog = openAdd();
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Himal" } });
    fireEvent.change(within(dialog).getByLabelText("Contact person"), {
      target: { value: "Ram" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add the Consultancy" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Another Consultancy already has this Partner Code.",
    );
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Himal");
    expect(within(dialog).getByLabelText("Contact person")).toHaveValue("Ram");
  });
});

describe("the list (stories 194 to 196)", () => {
  it("shows the code, how many joined, waiting, on a Trial and paying, and the switch", () => {
    inToasts(<ConsultancyList items={[ROW]} />);
    const row = screen.getByRole("row", { name: /Himal Education/ });
    expect(within(row).getByRole("link", { name: "Himal Education" })).toHaveAttribute(
      "href",
      `/admin/consultancies/${ID}`,
    );
    expect(row).toHaveTextContent("HIMAL26");
    expect(row).toHaveTextContent("3");
    // One line each (owner, 6 December 2026): the figures short, the contact and phone together.
    expect(within(row).getByText("waiting").parentElement).toHaveTextContent("1 waiting");
    expect(row).toHaveTextContent("1 waiting · 2 on a Trial · 0 paying");
    expect(screen.getAllByRole("columnheader").map((head) => head.textContent)).toEqual([
      ...["Consultancy", "Contact", "Partner Code", "Joined", "Its Students now", "Code"],
    ]);
    // A small copy sign beside the code, no word (owner, 6 December 2026); its name is spoken.
    const copy = within(row).getByRole("button", { name: "Copy the Partner Code HIMAL26" });
    expect(copy).toBeVisible();
    expect(copy).toHaveTextContent("");
    expect(copy).toHaveAttribute("title", "Copy");
    expect(within(row).getByRole("switch", { name: "Partner Code HIMAL26" })).toBeChecked();
    expect(row).toHaveTextContent("On");
  });

  it("copies the code and says so", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    inToasts(<ConsultancyList items={[ROW]} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy the Partner Code HIMAL26" }));
    expect(await screen.findByText("Copied HIMAL26.")).toBeVisible();
    expect(writeText).toHaveBeenCalledWith("HIMAL26");
    vi.unstubAllGlobals();
  });

  it("switches a code off, and puts it back when that is refused", async () => {
    actions.switchCodeAction.mockResolvedValue({ ok: true, data: { problem: "not-found" } });
    inToasts(<ConsultancyList items={[ROW]} />);
    const toggle = screen.getByRole("switch", { name: "Partner Code HIMAL26" });
    fireEvent.click(toggle);
    const sent: unknown = actions.switchCodeAction.mock.calls[0]?.[1];
    expect(sent instanceof FormData ? Object.fromEntries(sent) : null).toEqual({
      consultancyId: ID,
      active: "off",
    });
    await waitFor(() => {
      expect(toggle).toBeChecked();
    });
  });

  it("says there are none yet", () => {
    inToasts(<ConsultancyList items={[]} />);
    expect(screen.getByText(/No Consultancies yet/)).toBeVisible();
  });
});

describe("one Consultancy's cards (story 198)", () => {
  it("lets an unused code be changed with the details", () => {
    inToasts(<ConsultancyCards detail={DETAIL} />);
    expect(screen.getByLabelText("Change the Partner Code")).toHaveValue("HIMAL26");
    expect(screen.getByText(/No Student has used it yet/)).toBeVisible();
    expect(screen.getByLabelText("Name")).toHaveValue("Himal Education");
  });

  it("says a used code cannot be changed, and offers no box for it", () => {
    inToasts(<ConsultancyCards detail={{ ...DETAIL, codeUsed: true }} />);
    expect(screen.queryByLabelText("Change the Partner Code")).toBeNull();
    expect(screen.getByText(/Students have used this code, so it cannot be changed/)).toBeVisible();
  });

  it("checks the details before saving", () => {
    inToasts(<ConsultancyCards detail={DETAIL} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not an email" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      screen.getByText("Type an email address, like name@example.com, or leave it empty."),
    ).toBeVisible();
    expect(actions.editConsultancyAction).not.toHaveBeenCalled();
  });
});

describe("a Consultancy's Students", () => {
  it("opens each Student's page from their name", () => {
    const sita = {
      id: "s-1",
      name: "Sita Gurung",
      email: "sita@example.com",
      state: "waiting",
      askedAt: new Date("2026-12-03T06:00:00Z"),
      joinedAt: new Date("2026-12-01T06:00:00Z"),
    } as const;
    inToasts(<StudentsCard consultancyId={ID} rows={[sita]} />);
    expect(screen.getByRole("link", { name: "Sita Gurung" })).toHaveAttribute(
      "href",
      "/admin/students/s-1",
    );
  });
});
