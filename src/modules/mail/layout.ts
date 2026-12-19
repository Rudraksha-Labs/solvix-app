/**
 * The one email layout (story 257): short, plain words, Solvix's name, one narrow column that
 * reads on a phone, and a plain-text version of the same words. Everything put into it is
 * escaped; emails cannot use the design system's CSS variables, so its light values are copied
 * here by name (docs/design-system.md, section 2).
 */

const EMAIL_COLOURS = {
  paper: "#FBF6EC",
  surface: "#FFFDF8",
  ink: "#1D1A39",
  ink2: "#55506E",
  brand: "#6547E8",
  onBrand: "#FFFFFF",
} as const;

/** The last line of every email: where to get help (decision 226; replies go to Support). */
const HELP_LINE =
  "Reply to this email if you cannot log in. For other help, use Support in Solvix.";

export type MailAction = { readonly label: string; readonly url: string };

export type MailContent = {
  readonly subject: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly footer: string;
  readonly action?: MailAction;
};

export type RenderedMail = {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
};

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? "");
}

function webAddress(url: string): string {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  if (parsed === null || !["http:", "https:"].includes(parsed.protocol))
    throw new Error("The email's action is not a web address.");
  return parsed.toString();
}

function actionHtml(action: MailAction | undefined): string {
  if (action === undefined) return "";
  const style = `display:inline-block;background:${EMAIL_COLOURS.brand};color:${EMAIL_COLOURS.onBrand};text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;`;
  const link = `<a href="${escapeHtml(webAddress(action.url))}" style="${style}">${escapeHtml(action.label)}</a>`;
  return `<p style="margin:24px 0 0;">${link}</p>`;
}

function renderHtml(content: MailContent): string {
  const paragraphs = content.paragraphs
    .map((paragraph) => `<p style="margin:0 0 16px;">${escapeHtml(paragraph)}</p>`)
    .join("");
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta name="color-scheme" content="light"><title>${escapeHtml(content.subject)}</title></head>`,
    `<body style="margin:0;padding:0;background:${EMAIL_COLOURS.paper};">`,
    `<div style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:${EMAIL_COLOURS.ink};">`,
    `<p style="margin:0 0 24px;font-size:22px;font-weight:700;color:${EMAIL_COLOURS.brand};">Solvix</p>`,
    `<div style="background:${EMAIL_COLOURS.surface};border-radius:16px;padding:24px;">`,
    `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(content.heading)}</h1>`,
    `${paragraphs}${actionHtml(content.action)}</div>`,
    `<p style="margin:24px 0 0;font-size:13px;color:${EMAIL_COLOURS.ink2};">${escapeHtml(content.footer)}</p>`,
    `<p style="margin:8px 0 0;font-size:13px;color:${EMAIL_COLOURS.ink2};">${HELP_LINE}</p>`,
    "</div></body></html>",
  ].join("");
}

function renderText(content: MailContent): string {
  const action =
    content.action === undefined
      ? []
      : [`${content.action.label}: ${webAddress(content.action.url)}`];
  return [
    "Solvix",
    content.heading,
    ...content.paragraphs,
    ...action,
    `--\n${content.footer}\n${HELP_LINE}`,
  ].join("\n\n");
}

export function renderLayout(content: MailContent): RenderedMail {
  return { subject: content.subject, html: renderHtml(content), text: renderText(content) };
}
