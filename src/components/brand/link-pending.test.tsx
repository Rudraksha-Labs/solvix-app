import { render, screen } from "@testing-library/react";

import { LinkPending, PendingArea, PendingSection, useReportPending } from "./link-pending";

// Switching a tab (owner, 8 December 2026, decisions 192 and 194): while the link's page is on its
// way, the loader shows at once over the section below the tabs only; the header and the tabs
// stay. When the page has come, the loader goes.

const status = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", () => ({ useLinkStatus: () => status }));

function Page({ busy = false }: Readonly<{ busy?: boolean }>) {
  return (
    <PendingArea>
      <h1>Tests</h1>
      <nav aria-label="Module">
        <LinkPending />
      </nav>
      <Reporter busy={busy} />
      <PendingSection>
        <p>The list</p>
      </PendingSection>
    </PendingArea>
  );
}

function Reporter({ busy }: Readonly<{ busy: boolean }>) {
  useReportPending(busy);
  return null;
}

describe("a tab that is switching", () => {
  it("shows the loader inside the section below the tabs, not over the page", () => {
    status.pending = true;
    render(<Page />);
    const loader = screen.getByRole("status", { name: "Loading" });
    expect(loader).toHaveAttribute("data-section", "true");
    expect(loader.closest("[aria-busy='true'][data-pending-section]")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Tests" })).toBeVisible();
    expect(screen.getByText("The list")).toBeInTheDocument();
  });

  it("shows nothing once the page has come", () => {
    status.pending = false;
    render(<Page />);
    expect(screen.queryByRole("status", { name: "Loading" })).not.toBeInTheDocument();
  });

  it("shows the loader in the section while a select's choice is on its way, and not after", () => {
    status.pending = false;
    const { rerender } = render(<Page busy />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    rerender(<Page busy={false} />);
    expect(screen.queryByRole("status", { name: "Loading" })).not.toBeInTheDocument();
  });
});
