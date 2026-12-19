import { createTransport } from "nodemailer";

import { smtpOptions, smtpTransport, transportFrom } from "./smtp";

const MAIL = {
  to: "sita@example.com",
  subject: "Solvix test email",
  html: "<p>Hello</p>",
  text: "Hello",
};

describe("the SMTP adapter of the mail port", () => {
  it("sends from Solvix's address, replies going to Support, with HTML and plain text", async () => {
    const sent: unknown[] = [];
    const json = createTransport({ jsonTransport: true });
    const transport = transportFrom(
      {
        sendMail: async (message) => {
          sent.push(JSON.parse((await json.sendMail(message)).message));
        },
      },
      { from: "no-reply@solvix.example", replyTo: "support@solvix.example" },
    );
    await transport.send(MAIL);
    expect(sent).toEqual([
      expect.objectContaining({
        from: { address: "no-reply@solvix.example", name: "Solvix" },
        replyTo: [{ address: "support@solvix.example", name: "Solvix Support" }],
        to: [{ address: "sita@example.com", name: "" }],
        subject: "Solvix test email",
        html: "<p>Hello</p>",
        text: "Hello",
      }),
    ]);
  });

  it("logs in only when the deploy values give a user and password", () => {
    const base = { host: "smtp.example", port: 587 };
    expect(smtpOptions(base)).toEqual({
      host: "smtp.example",
      port: 587,
      secure: false,
      requireTLS: false,
    });
    expect(smtpOptions({ ...base, user: "mailer", password: "a-mail-password" })).toMatchObject({
      auth: { user: "mailer", pass: "a-mail-password" },
    });
  });

  it("uses TLS from the start on port 465 and requires it on 587 when logging in", () => {
    expect(smtpOptions({ host: "smtp.example", port: 465 })).toMatchObject({ secure: true });
    expect(
      smtpOptions({ host: "smtp.example", port: 587, user: "mailer", password: "a-mail-password" }),
    ).toMatchObject({ secure: false, requireTLS: true });
  });

  it("builds a transport from the deploy values without connecting", () => {
    const transport = smtpTransport({
      host: "localhost",
      port: 1,
      from: "no-reply@solvix.local",
      replyTo: "support@solvix.local",
    });
    expect(typeof transport.send).toBe("function");
  });
});
