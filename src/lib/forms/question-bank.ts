import { z } from "zod";

import { defineForm } from "@/lib/entry";

/**
 * The Question Bank's forms (ticket 18; stories 226 to 231): publish, hide, copy and delete name
 * one Test by its id. One schema, used by the page and checked again by the server (ADR 0010).
 * Safe in the browser.
 */
export const testIdForm = defineForm(z.strictObject({ testId: z.uuid() }));
