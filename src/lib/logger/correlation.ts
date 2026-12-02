import { z } from "zod";

/** The header the proxy sets on every request; carried into every job a request starts. */
export const CORRELATION_HEADER = "x-correlation-id";

const correlationIdSchema = z.uuid();

export function newCorrelationId(): string {
  return crypto.randomUUID();
}

/** The request's correlation id when it is a well-formed one, else a new one. */
export function correlationIdFrom(headers: Headers): string {
  const result = correlationIdSchema.safeParse(headers.get(CORRELATION_HEADER));
  return result.success ? result.data : newCorrelationId();
}
