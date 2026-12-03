import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { ToastProvider } from "@/components/toast/toast";
import type { AdminListItem } from "@/modules/accounts";

import { AdminsList } from "./admins-list";

const actions = vi.hoisted(() => ({
  deactivateAdmin: vi.fn(),
  reactivateAdmin: vi.fn(),
  sendInviteAgain: vi.fn(),
  cancelInvite: vi.fn(),
  inviteAdmin: vi.fn(),
}));
vi.mock("./actions", () => actions);

const ME: AdminListItem = {
  id: "11111111-1111-4111-8111-111111111111",
  kind: "admin",
  name: "Asha Admin",
  email: "asha@solvix.example",
  state: "active",
  you: true,
  deactivateBlocked: "yourself",
};
const OTHER: AdminListItem = {
  ...ME,
  id: "22222222-2222-4222-8222-222222222222",
  name: "Bikash Admin",
  email: "bikash@solvix.example",
  you: false,
  deactivateBlocked: null,
};
const GONE: AdminListItem = {
  ...OTHER,
  id: "33333333-3333-4333-8333-333333333333",
  name: "Chandra",
  email: "c@solvix.example",
  state: "deactivated",
};
const INVITE: AdminListItem = {
  id: "44444444-4444-4444-8444-444444444444",
  kind: "invite",
  name: null,
  email: "new@solvix.example",
  state: "invited",
  you: false,
  deactivateBlocked: null,
};

function show(admins: readonly AdminListItem[]): void {
  render(
    <ToastProvider>
      <AdminsList admins={admins} />
    </ToastProvider>,
  );
}

function row(text: string): HTMLElement {
  const found = screen.getByText(text).closest("li");
  if (found === null) throw new Error("no row");
  return found;
}

describe("the list of Admins (stories 176 and 177)", () => {
  it("shows each state in words, and the right actions for it", () => {
    show([ME, OTHER, GONE, INVITE]);
    expect(within(row("Asha Admin")).getByText("Active")).toBeInTheDocument();
    expect(within(row("Asha Admin")).getByText("You")).toBeInTheDocument();
    expect(within(row("Chandra")).getByText("Deactivated")).toBeInTheDocument();
    expect(within(row("Chandra")).getByRole("button", { name: "Reactivate" })).toBeEnabled();
    const invite = row("new@solvix.example");
    expect(within(invite).getByText("Not joined yet")).toBeInTheDocument();
    expect(within(invite).getByText("Invited, not joined yet")).toBeInTheDocument();
    expect(within(invite).getByRole("button", { name: "Send the code again" })).toBeEnabled();
    expect(within(invite).getByRole("button", { name: "Cancel the invite" })).toBeEnabled();
  });

  it("turns Deactivate off for yourself and says why beside it", () => {
    show([ME, OTHER]);
    const button = within(row("Asha Admin")).getByRole("button", { name: "Deactivate" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(
      "You cannot deactivate yourself. Ask another Admin.",
    );
    expect(within(row("Bikash Admin")).getByRole("button", { name: "Deactivate" })).toBeEnabled();
  });

  it("asks before deactivating, and the safe choice keeps them", () => {
    show([ME, OTHER]);
    fireEvent.click(within(row("Bikash Admin")).getByRole("button", { name: "Deactivate" }));
    const dialog = screen.getByRole("dialog", { name: "Deactivate Bikash Admin?" });
    expect(dialog).toHaveTextContent("will not be able to open the admin panel");
    fireEvent.click(within(dialog).getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(actions.deactivateAdmin).not.toHaveBeenCalled();
  });

  it("deactivates when confirmed, and says so", async () => {
    actions.deactivateAdmin.mockResolvedValue({
      ok: true,
      data: { ok: true, name: "Bikash Admin" },
    });
    show([ME, OTHER]);
    fireEvent.click(within(row("Bikash Admin")).getByRole("button", { name: "Deactivate" }));
    const dialog = screen.getByRole("dialog", { name: "Deactivate Bikash Admin?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Bikash Admin is deactivated.");
    });
    const sent: unknown = actions.deactivateAdmin.mock.calls[0]?.[1];
    expect(sent instanceof FormData ? sent.get("adminId") : null).toBe(OTHER.id);
  });

  it("asks before cancelling an invite", () => {
    show([INVITE]);
    fireEvent.click(screen.getByRole("button", { name: "Cancel the invite" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel the invite to new@solvix.example?" });
    expect(within(dialog).getByRole("button", { name: "Keep it" })).toBeInTheDocument();
  });
});
