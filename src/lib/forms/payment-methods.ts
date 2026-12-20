import { z } from "zod";

/**
 * Payment Methods (Payment Methods work, decisions 238 and 239; spec, Implementation Decisions):
 * the ways to pay an Admin keeps in Settings › Premium, each with its payment app, a name, a
 * payment picture (the picture from the payment app, with the QR code) and short steps. The
 * payment apps are code, not Settings: adding one means adding one entry here and its logo file.
 * Safe to import in the browser.
 */

export const PAYMENT_METHODS_MAX = 5;
export const METHOD_NAME_MAX = 40;
export const METHOD_STEPS_MAX = 250;

export const PROVIDER_IDS = ["esewa", "khalti", "fonepay", "bank", "other"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** A plain icon for an app with no logo of its own. */
export type ProviderIcon = "bank" | "qr";

export type Provider = {
  readonly label: string;
  /**
   * The official logo file, from the company's own website (eSewa: cdn.esewa.com.np; Khalti:
   * Khalti's own file store, "khalti by IME"; Fonepay: fonepay.com), trimmed of white space and
   * kept in `public/payment-logos/`. Never a drawn copy. Null for an app shown by a plain icon.
   */
  readonly logo: { readonly src: string; readonly width: number; readonly height: number } | null;
  readonly icon: ProviderIcon;
};

export const PROVIDERS: Readonly<Record<ProviderId, Provider>> = {
  esewa: {
    label: "eSewa",
    logo: { src: "/payment-logos/esewa.png", width: 177, height: 47 },
    icon: "qr",
  },
  khalti: {
    label: "Khalti",
    logo: { src: "/payment-logos/khalti.png", width: 219, height: 120 },
    icon: "qr",
  },
  fonepay: {
    label: "Fonepay",
    logo: { src: "/payment-logos/fonepay.png", width: 150, height: 46 },
    icon: "qr",
  },
  bank: { label: "Bank transfer", logo: null, icon: "bank" },
  other: { label: "Other", logo: null, icon: "qr" },
};

/** The name a new method of this app starts with: the app's own name; none for "Other". */
export function nameFromProvider(provider: ProviderId): string {
  return provider === "other" ? "" : PROVIDERS[provider].label;
}

/**
 * Whether the logo already says the name (the name is the app's own), so the name is not shown
 * again beside it; the logo then carries the name for a screen reader.
 */
export function logoSaysName(method: {
  readonly provider: ProviderId;
  readonly name: string;
}): boolean {
  const { logo, label } = PROVIDERS[method.provider];
  return logo !== null && method.name.trim().toLowerCase() === label.toLowerCase();
}

/** One line of plain text: no control characters at all. */
const ONE_LINE = /^[^\p{Cc}]*$/u;
/** Plain text on several lines: line breaks and nothing else of the control characters. */
const onLines = (text: string): boolean => ONE_LINE.test(text.replace(/\r?\n/gu, ""));

export const paymentMethodSchema = z.strictObject({
  id: z.uuid("Add the payment method again."),
  provider: z.enum(PROVIDER_IDS, "Choose a payment app."),
  name: z
    .string("Write the name Students see.")
    .trim()
    .min(1, "Write the name Students see.")
    .max(METHOD_NAME_MAX, `Use at most ${String(METHOD_NAME_MAX)} characters.`)
    .regex(ONE_LINE, "Write the name on one line."),
  pictureFileId: z.uuid("Upload the payment picture."),
  steps: z
    .string("Write the steps, or leave them empty.")
    .trim()
    .max(METHOD_STEPS_MAX, `Use at most ${String(METHOD_STEPS_MAX)} characters.`)
    .refine(onLines, "Use plain text."),
});

export type PaymentMethod = z.output<typeof paymentMethodSchema>;

export const paymentMethodsSchema = z
  .array(paymentMethodSchema, "Add the payment methods again.")
  .max(PAYMENT_METHODS_MAX, `Add at most ${String(PAYMENT_METHODS_MAX)} payment methods.`)
  .superRefine((methods, context) => {
    methods.forEach((method, index) => {
      if (methods.findIndex((other) => other.id === method.id) !== index)
        context.addIssue({
          code: "custom",
          path: [index, "id"],
          message: "Add the payment method again.",
        });
    });
  });

/**
 * A Payment Method as the Premium Request page and the Admin's preview show it (ticket 03): its
 * picture by a short-lived address, or null when it has none yet or it cannot be read.
 */
export type PaymentShown = {
  readonly id: string;
  readonly provider: ProviderId;
  readonly name: string;
  readonly steps: string;
  readonly pictureUrl: string | null;
};
