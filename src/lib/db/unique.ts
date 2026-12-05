const UNIQUE_VIOLATION = "23505";

function hasUniqueCode(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === UNIQUE_VIOLATION
  );
}

/**
 * True when PostgreSQL refused a write because a unique rule was broken (a code already taken,
 * a second open link): the database has the last word when two requests cross. Drizzle wraps
 * the driver's error, so its cause is looked at too.
 */
export function isUniqueViolation(error: unknown): boolean {
  if (hasUniqueCode(error)) return true;
  return (
    typeof error === "object" && error !== null && "cause" in error && hasUniqueCode(error.cause)
  );
}
