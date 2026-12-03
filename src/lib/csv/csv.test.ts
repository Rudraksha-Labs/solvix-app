import { csvFileName, toCsv } from "./csv";

// Ticket 13 (story 197): a Consultancy's Students as a CSV file whose fields can never be read
// as formulas by a spreadsheet (CSV injection), and whose quotes and line breaks stay inside
// their field.

describe("a CSV file", () => {
  it("quotes every field and ends each row with CRLF", () => {
    expect(
      toCsv([
        ["Name", "Email"],
        ["Sita Gurung", "sita@example.com"],
      ]),
    ).toBe('﻿"Name","Email"\r\n"Sita Gurung","sita@example.com"\r\n');
  });

  it("doubles quotes and keeps commas and line breaks inside the field", () => {
    expect(toCsv([['Say "hi", then\nleave']])).toBe('﻿"Say ""hi"", then\nleave"\r\n');
  });

  it.each(["=1+1", "+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1", '=HYPERLINK("x")'])(
    "never lets %j be read as a formula",
    (field) => {
      const line = toCsv([[field]]).slice(1);
      expect(line.startsWith("\"'")).toBe(true);
    },
  );

  it("leaves ordinary text, numbers in words and empty fields alone", () => {
    expect(toCsv([["", "Basic", "3 Dec 2026"]])).toBe('﻿"","Basic","3 Dec 2026"\r\n');
  });
});

describe("a CSV file's name", () => {
  it("is made of the code in small letters and what it holds", () => {
    expect(csvFileName("HIMAL26", "students")).toBe("himal26-students.csv");
  });

  it("keeps only letters, digits and dashes", () => {
    expect(csvFileName("../<x>", "students")).toBe("x-students.csv");
  });
});
