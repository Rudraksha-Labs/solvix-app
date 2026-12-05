import { resolveEntry, supportHref, supportQuery, ticketForm } from "./support";

// Ticket 42: the Admin's Support page address and its forms.

describe("the Support page's address", () => {
  it("keeps the filters and the open ticket, and nothing when none is set", () => {
    expect(supportHref({})).toBe("/admin/support");
    expect(supportHref({ status: "in-progress", subject: "test", open: 1041 })).toBe(
      "/admin/support?status=in-progress&subject=test&open=ST-1041",
    );
  });

  it("reads back what it writes, and refuses anything else", () => {
    expect(supportQuery.parse({ status: "open", open: "ST-1041" })).toEqual({
      status: "open",
      open: 1041,
    });
    const refused = [
      { status: "closed" },
      { subject: "<script>" },
      { open: "1041" },
      { open: "ST-0" },
      { page: "2" },
    ];
    for (const query of refused) expect(supportQuery.safeParse(query).success).toBe(false);
  });
});

describe("the Admin's forms", () => {
  it("needs a note of plain text, at most 500 characters, to resolve", () => {
    const ticketId = "7d4f0f5e-8f0e-4b8e-9a5e-1d2c3b4a5f6e";
    expect(resolveEntry.safeParse({ ticketId, note: "Fixed the key." }).success).toBe(true);
    for (const note of ["", "   ", "x".repeat(501), "bad\u0000note"])
      expect(resolveEntry.safeParse({ ticketId, note }).success).toBe(false);
    expect(resolveEntry.safeParse({ ticketId, note: "Fine", extra: 1 }).success).toBe(false);
    expect(ticketForm.check({ ticketId }).ok).toBe(true);
    expect(ticketForm.check({ ticketId: "1 OR 1=1" }).ok).toBe(false);
  });
});
