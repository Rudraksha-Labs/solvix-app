import { render, screen } from "@testing-library/react";

import type { StudentLink } from "@/modules/consultancies";

import { ConsultancyLinkShown, type LinkedTrial } from "./consultancy-link";

// Ticket 15 (stories 19, 20, 27, 29, 30 and 31; prototype: Settings, Consultancy): the link as it
// stands, with the Trial while it runs or once it ended; a Student who cannot have a Trial is
// never promised one.

vi.mock("../../_partner-code/actions", () => ({ sendMyPartnerCode: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const OFFER = { days: 3, tierName: "Plus" };
const LINK: StudentLink = {
  state: "approved",
  consultancy: "Himal Education",
  partnerCode: "HIMAL26",
  askedAt: new Date("2026-12-01T06:00:00Z"),
  decidedAt: new Date("2026-12-02T06:00:00Z"),
  decidedBy: null,
  reason: null,
};
const RUNNING: LinkedTrial = {
  state: "running",
  tierName: "Plus",
  rank: 1,
  days: 3,
  daysLeft: 2,
  endsAt: new Date("2026-12-05T06:00:00Z"),
};

function shown(props: Partial<Parameters<typeof ConsultancyLinkShown>[0]>) {
  return render(
    <ConsultancyLinkShown
      link={LINK}
      offer={OFFER}
      tierName="Basic"
      freeTier="Basic"
      trial={null}
      {...props}
    />,
  );
}

describe("linked (stories 20 and 27)", () => {
  it("shows the Trial running with its mark, days left and end, and that the link is for good", () => {
    shown({ trial: RUNNING });
    expect(screen.getByText("Linked")).toBeInTheDocument();
    expect(screen.getByText("Trial")).toBeInTheDocument();
    expect(screen.getByText("2 days of your Trial left")).toBeInTheDocument();
    expect(
      screen.getByText(/It ends on 5 Dec 2026\. After that you are on Basic unless you send/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /See the Tiers/ })).toHaveAttribute("href", "/tiers");
    expect(screen.getByText("This link cannot be changed once it is made.")).toBeInTheDocument();
  });

  it("says the Trial ended, when it has and the Student is not paying (story 29)", () => {
    shown({ trial: { state: "ended", tierName: "Plus", days: 3 } });
    expect(screen.getByText(/Your 3-day Plus Trial has ended\./)).toBeInTheDocument();
  });

  it("says nothing of a Trial when none was given", () => {
    shown({});
    expect(screen.queryByText(/Trial/)).not.toBeInTheDocument();
  });
});

describe("waiting (story 25) and not approved (story 30)", () => {
  it("promises the Trial only to a Student who can have one (story 31)", () => {
    shown({ link: { ...LINK, state: "waiting", decidedAt: null } });
    expect(screen.getByText(/Your 3-day Plus Trial begins when it is approved\./)).toBeVisible();
  });

  it("promises nothing to a Student who pays or has had a Trial", () => {
    shown({ link: { ...LINK, state: "waiting", decidedAt: null }, offer: null });
    expect(screen.getByText(/waiting for an Admin to approve it/)).toBeVisible();
    expect(screen.queryByText(/Trial/)).not.toBeInTheDocument();
  });

  it("shows the Admin's reason and lets the Student enter a code again", () => {
    shown({ link: { ...LINK, state: "rejected", reason: "Not one of ours" } });
    expect(screen.getByText("Not approved")).toBeInTheDocument();
    expect(screen.getByText("Not one of ours")).toBeInTheDocument();
    expect(screen.getByLabelText("Partner Code")).toBeInTheDocument();
  });
});

describe("no link (story 19)", () => {
  it("offers the code box, with or without the Trial", () => {
    shown({ link: null, offer: null });
    expect(
      screen.getByText(/enter its Partner Code\. An Admin approves the link\.$/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Partner Code")).toBeInTheDocument();
  });
});
