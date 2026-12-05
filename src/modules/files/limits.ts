import type { TryLimit } from "@/lib/rate-limit";

/**
 * How many files may be uploaded before the uploader is slowed down (ticket 44; spec, Security),
 * by the uploader and by their network address, so nobody can fill the private store. A Student
 * sends a proof of payment with a Premium Request and a screenshot with a report; an Admin sends
 * Test folders and the entry form's pictures and recordings. Security limits, not Settings: an
 * Admin does not tune them.
 */
const ONE_HOUR = 60 * 60;

export const UPLOAD_LIMITS = {
  proof: {
    name: "proof-upload",
    byAccount: { limit: 10, windowSeconds: ONE_HOUR },
    byAddress: { limit: 30, windowSeconds: ONE_HOUR },
  },
  screenshot: {
    name: "screenshot-upload",
    byAccount: { limit: 10, windowSeconds: ONE_HOUR },
    byAddress: { limit: 30, windowSeconds: ONE_HOUR },
  },
  /** Test folders and the files of the entry form and of an imported Test (an Admin's work). */
  test: {
    name: "test-upload",
    byAccount: { limit: 300, windowSeconds: ONE_HOUR },
    byAddress: { limit: 600, windowSeconds: ONE_HOUR },
  },
} as const satisfies Readonly<Record<string, TryLimit>>;
