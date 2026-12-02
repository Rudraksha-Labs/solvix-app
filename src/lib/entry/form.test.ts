import { z } from "zod";

import { defineForm } from "./form";

const goalForm = defineForm(
  z.strictObject({ band: z.coerce.number().min(4).max(9), examDate: z.iso.date().optional() }),
);

describe("defineForm", () => {
  it("checks plain values, as the page does before sending", () => {
    expect(goalForm.check({ band: 7 })).toEqual({ ok: true, data: { band: 7 } });
    expect(goalForm.check({ band: 10 }).ok).toBe(false);
  });

  it("checks form data with the same schema, as the server does", () => {
    const data = new FormData();
    data.set("band", "6.5");
    data.set("examDate", "2027-01-15");
    expect(goalForm.checkFormData(data)).toEqual({
      ok: true,
      data: { band: 6.5, examDate: "2027-01-15" },
    });
  });

  it("refuses an unknown field in form data", () => {
    const data = new FormData();
    data.set("band", "7");
    data.set("role", "admin");
    expect(goalForm.checkFormData(data)).toMatchObject({
      ok: false,
      error: { code: "unknown_fields" },
    });
  });
});
