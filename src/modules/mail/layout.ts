/**
 * The one email layout (story 257; design A "Classic card", owner, 19 December 2026): the Solvix
 * logo on top, a white card with a violet line, the heading, the words, a code in its own box or
 * one button, then a footer with links. One column at most 600 px wide that reads on a phone, and
 * a plain-text version of the same words. Built from layout tables with inline styles, as mail
 * apps need; the logo is four coloured cells, so it shows when pictures are blocked. Everything
 * put into it is escaped; emails cannot use the design system's CSS variables, so its light
 * values are copied here by name (docs/design-system.md, sections 2 and 8).
 */

const EMAIL_COLOURS = {
  paper: "#FBF6EC",
  surface: "#FFFDF8",
  line: "#E4D9C3",
  edge: "#D2C4A8",
  ink: "#1D1A39",
  ink2: "#55506E",
  brand: "#6547E8",
  brandEdge: "#4329B8",
  brandSoft: "#ECE7FF",
  brandInk: "#4A30C4",
  onBrand: "#FFFFFF",
  reading: "#FF6F5B",
  listening: "#45ABF5",
  writing: "#FFC736",
  speaking: "#43D1A8",
} as const;

/** The design system's fonts first; mail apps without them (Gmail) fall back to Arial. */
const DISPLAY_FONT = "'Fredoka','Trebuchet MS',Arial,sans-serif";
const BODY_FONT = "'Albert Sans',Arial,Helvetica,sans-serif";
const FONTS_LINK =
  '<link href="https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;600;700&amp;family=Fredoka:wght@600;700&amp;display=swap" rel="stylesheet">';
const PHONE_CSS =
  "<style>body{margin:0;padding:0;}@media (max-width:600px){.px{padding-left:20px!important;padding-right:20px!important;}.h1{font-size:24px!important;}.code{font-size:30px!important;letter-spacing:6px!important;}}</style>";

/** The words under the links in every footer. */
const MAKER_LINE = "Solvix · IELTS practice by Rudraksha Labs";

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
  /** A one-time code, shown in its own box after the paragraphs. */
  readonly code?: string;
  /** The site's address, for the footer's links. */
  readonly site?: string;
  /** Who reads it: a Student (the default) or an Admin, whose links go to the admin area. */
  readonly reader?: "student" | "admin";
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

const LAYOUT_TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

function logoHtml(): string {
  const cell = (colour: string, round: boolean): string =>
    `<td style="width:13px;height:13px;background:${colour};border-radius:${round ? "7px" : "4px"};font-size:0;line-height:0;">&nbsp;</td>`;
  const gap = '<td style="width:2px;font-size:0;line-height:0;">&nbsp;</td>';
  const shapes =
    `<table ${LAYOUT_TABLE} style="border-collapse:separate;"><tr>${cell(EMAIL_COLOURS.reading, false)}${gap}${cell(EMAIL_COLOURS.listening, true)}</tr>` +
    `<tr><td colspan="3" style="height:2px;font-size:0;line-height:0;">&nbsp;</td></tr>` +
    `<tr>${cell(EMAIL_COLOURS.writing, true)}${gap}${cell(EMAIL_COLOURS.speaking, false)}</tr></table>`;
  return (
    `<table ${LAYOUT_TABLE}><tr><td style="vertical-align:middle;">${shapes}</td>` +
    `<td style="vertical-align:middle;padding-left:10px;font-family:${DISPLAY_FONT};font-weight:700;font-size:24px;letter-spacing:-0.01em;color:${EMAIL_COLOURS.ink};">Solvix</td></tr></table>`
  );
}

function paragraphHtml(text: string, colour: string, size: number): string {
  return `<p style="margin:0 0 16px;font-family:${BODY_FONT};font-size:${String(size)}px;line-height:1.6;color:${colour};">${escapeHtml(text)}</p>`;
}

function codeHtml(code: string | undefined): string {
  if (code === undefined) return "";
  return (
    `<table ${LAYOUT_TABLE} style="margin:8px 0 24px;"><tr>` +
    `<td class="code" style="background:${EMAIL_COLOURS.brandSoft};border:2px dashed ${EMAIL_COLOURS.brand};border-radius:14px;padding:16px 28px;font-family:${DISPLAY_FONT};font-weight:700;font-size:36px;letter-spacing:8px;color:${EMAIL_COLOURS.brandInk};">${escapeHtml(code)}</td>` +
    "</tr></table>"
  );
}

function actionHtml(action: MailAction | undefined): string {
  if (action === undefined) return "";
  const style = `display:inline-block;padding:14px 26px;font-family:${DISPLAY_FONT};font-weight:600;font-size:17px;letter-spacing:0.01em;color:${EMAIL_COLOURS.onBrand};text-decoration:none;border-radius:14px;`;
  return (
    `<table ${LAYOUT_TABLE} style="margin:8px 0 24px;"><tr>` +
    `<td style="border-radius:14px;background:${EMAIL_COLOURS.brand};box-shadow:0 4px 0 ${EMAIL_COLOURS.brandEdge};">` +
    `<a href="${escapeHtml(webAddress(action.url))}" style="${style}">${escapeHtml(action.label)}</a></td></tr></table>`
  );
}

type FooterLink = { readonly label: string; readonly url: string };

function footerLinks(
  site: string | undefined,
  reader: MailContent["reader"],
): readonly FooterLink[] {
  if (site === undefined) return [];
  if (reader === "admin")
    return [{ label: "Open Solvix Admin", url: webAddress(new URL("/admin", site).toString()) }];
  return [
    { label: "Open Solvix", url: webAddress(new URL("/", site).toString()) },
    { label: "Support", url: webAddress(new URL("/tickets", site).toString()) },
    { label: "Email settings", url: webAddress(new URL("/settings", site).toString()) },
  ];
}

function footerHtml(content: MailContent): string {
  const links = footerLinks(content.site, content.reader)
    .map(
      (link) =>
        `<a href="${escapeHtml(link.url)}" style="color:${EMAIL_COLOURS.brandInk};text-decoration:underline;font-weight:600;">${link.label}</a>`,
    )
    .join(`<span style="color:${EMAIL_COLOURS.edge};padding:0 8px;">&middot;</span>`);
  const style = `margin:0 0 8px;font-family:${BODY_FONT};font-size:13px;line-height:1.6;color:${EMAIL_COLOURS.ink2};`;
  return (
    `<tr><td style="padding:28px 8px 0;">` +
    (links === "" ? "" : `<p style="${style}margin-bottom:12px;">${links}</p>`) +
    `<p style="${style}">${escapeHtml(content.footer)}</p>` +
    `<p style="${style}">${HELP_LINE}</p>` +
    `<p style="${style}margin-top:12px;">${escapeHtml(MAKER_LINE)}</p></td></tr>`
  );
}

function renderHtml(content: MailContent): string {
  // A code comes right after the first paragraph, which says what to do with it.
  const [first = "", ...rest] = content.paragraphs.map((paragraph) =>
    paragraphHtml(paragraph, EMAIL_COLOURS.ink, 16),
  );
  const words = first + codeHtml(content.code) + rest.join("");
  const heading = `<h1 class="h1" style="margin:0 0 16px;font-family:${DISPLAY_FONT};font-weight:600;font-size:28px;line-height:1.25;letter-spacing:-0.01em;color:${EMAIL_COLOURS.ink};">${escapeHtml(content.heading)}</h1>`;
  const card =
    `<tr><td style="background:${EMAIL_COLOURS.surface};border:1px solid ${EMAIL_COLOURS.line};border-radius:20px;">` +
    `<table ${LAYOUT_TABLE} width="100%"><tr><td style="height:6px;background:${EMAIL_COLOURS.brand};border-radius:20px 20px 0 0;font-size:0;line-height:0;">&nbsp;</td></tr>` +
    `<tr><td class="px" style="padding:36px 40px 16px;">${heading}${words}${actionHtml(content.action)}</td></tr></table></td></tr>`;
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta name="color-scheme" content="light"><title>${escapeHtml(content.subject)}</title>`,
    `${FONTS_LINK}${PHONE_CSS}</head>`,
    `<body style="margin:0;padding:0;background:${EMAIL_COLOURS.paper};">`,
    `<table ${LAYOUT_TABLE} width="100%" style="background:${EMAIL_COLOURS.paper};"><tr><td align="center" style="padding:32px 12px;">`,
    `<table ${LAYOUT_TABLE} width="100%" style="max-width:600px;">`,
    `<tr><td style="padding:0 8px 20px;">${logoHtml()}</td></tr>`,
    card,
    footerHtml(content),
    "</table></td></tr></table></body></html>",
  ].join("");
}

function renderText(content: MailContent): string {
  const code = content.code === undefined ? [] : [`Your code: ${content.code}`];
  const action =
    content.action === undefined
      ? []
      : [`${content.action.label}: ${webAddress(content.action.url)}`];
  const links = footerLinks(content.site, content.reader).map(
    (link) => `${link.label}: ${link.url}`,
  );
  const [first = "", ...rest] = content.paragraphs;
  return [
    "Solvix",
    content.heading,
    first,
    ...code,
    ...rest,
    ...action,
    [`--`, content.footer, HELP_LINE, ...links, MAKER_LINE].join("\n"),
  ].join("\n\n");
}

export function renderLayout(content: MailContent): RenderedMail {
  return { subject: content.subject, html: renderHtml(content), text: renderText(content) };
}
