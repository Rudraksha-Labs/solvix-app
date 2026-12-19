import { HOSTILE_STRINGS } from "@tests/support/hostile-input";

import { renderLayout } from "./layout";

const BASE = {
  subject: "Your code",
  heading: "Confirm your email",
  paragraphs: ["Your code is below.", "It works for 30 minutes."],
  footer: "You get this email because you have a Solvix account.",
};

describe("the shared email layout (story 257)", () => {
  it("carries Solvix's name, the heading and every paragraph, in HTML and in plain text", () => {
    const mail = renderLayout(BASE);
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain("Solvix");
      expect(part).toContain("Confirm your email");
      expect(part).toContain("It works for 30 minutes.");
      expect(part).toContain(BASE.footer);
    }
  });

  it("ends every email with where to get help (decision 226)", () => {
    const mail = renderLayout(BASE);
    const help = "Reply to this email if you cannot log in. For other help, use Support in Solvix.";
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain(help);
      expect(part.indexOf(help)).toBeGreaterThan(part.indexOf(BASE.footer));
    }
  });

  it("is readable on a phone: a viewport, one narrow column, and no wide tables", () => {
    const { html } = renderLayout(BASE);
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toContain("max-width:560px");
    expect(html).not.toContain("<table");
    expect(html).toContain('<html lang="en">');
  });

  it("has a plain-text version with no markup, the action written as its address", () => {
    const { text } = renderLayout({
      ...BASE,
      action: { label: "See the Tests", url: "https://solvix.example/tests" },
    });
    expect(text).not.toMatch(/<[a-z/]/i);
    expect(text).toContain("See the Tests: https://solvix.example/tests");
  });

  it("shows the action as a button link in the HTML", () => {
    const { html } = renderLayout({
      ...BASE,
      action: { label: "See the Tests", url: "https://solvix.example/tests" },
    });
    expect(html).toMatch(/<a href="https:\/\/solvix\.example\/tests"[^>]*>See the Tests<\/a>/);
  });

  it.each(HOSTILE_STRINGS)("keeps %s as plain text in the HTML, never as markup", (hostile) => {
    const { html } = renderLayout({
      ...BASE,
      subject: hostile,
      heading: hostile,
      paragraphs: [hostile],
      action: { label: hostile, url: `https://solvix.example/?q=${hostile}` },
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("</style><style>");
    expect(html).not.toContain("onerror=alert(1)>");
  });

  it.each(["javascript:alert(1)", "not an address", "mailto:eve@example.com"])(
    "refuses an action that is not a web address: %s",
    (url) => {
      expect(() => renderLayout({ ...BASE, action: { label: "Open", url } })).toThrow(
        "not a web address",
      );
    },
  );
});
