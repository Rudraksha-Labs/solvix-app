import { AsyncLocalStorage } from "node:async_hooks";

import { newCorrelationId } from "@/lib/logger";

/**
 * The correlation id of the request Accounts is serving, so that the emails Better Auth asks it
 * to send (from inside its own calls) carry the request's id into their jobs (TRD, Logging).
 */
const current = new AsyncLocalStorage<string>();

export function withCorrelationId<T>(correlationId: string, run: () => Promise<T>): Promise<T> {
  return current.run(correlationId, run);
}

export function currentCorrelationId(): string {
  return current.getStore() ?? newCorrelationId();
}
