/**
 * The one email a Student may switch off is "new Tests" (story 23); it is off until they turn it
 * on, and every other email is always sent (decision 112). The choice is kept by Accounts; Mail
 * only asks.
 */
export const OPTIONAL_EMAILS = ["new-tests"] as const;

export type OptionalEmail = (typeof OPTIONAL_EMAILS)[number];

export type EmailChoices = {
  /** Has this Student turned this email on? */
  readonly wantsEmail: (studentId: string, email: OptionalEmail) => Promise<boolean>;
};

/**
 * Every optional email off, its default, until Accounts keeps each Student's choice (ticket 12
 * replaces this with the Student's own choice).
 */
export const OPTIONAL_EMAILS_OFF: EmailChoices = {
  wantsEmail: () => Promise.resolve(false),
};
