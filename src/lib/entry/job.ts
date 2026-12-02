import { z } from "zod";

import type { Logger } from "@/lib/logger";

import { parseStrict, type EntrySchema } from "./parse";

/**
 * Every background job is defined with `defineJob` (ADR 0008, ADR 0010). Its payload is checked
 * with a strict schema when it is sent and again when the worker takes it, and it carries the
 * correlation id of the request that started it (TRD, Logging).
 */

export type JobEnvelope<T> = { readonly correlationId: string; readonly data: T };

export type JobContext = { readonly correlationId: string; readonly logger: Logger };

/** A failed run is tried again up to `limit` times, each wait twice the one before. */
export type JobRetry = { readonly limit: number; readonly delaySeconds: number };

/** What the sending side needs: the name, the checked payload and the retries. */
export type QueueableJob<S extends EntrySchema> = {
  readonly name: string;
  readonly schema: S;
  readonly retry: JobRetry | null;
  /** The payload to queue, checked now: a wrong one is a programming error and throws. */
  readonly envelope: (data: z.input<S>, correlationId: string) => JobEnvelope<z.output<S>>;
};

export type JobDefinition<S extends EntrySchema> = QueueableJob<S> & {
  /** Run one queued payload; a wrong one is refused, logged without its values, and thrown. */
  readonly handle: (raw: unknown, logger: Logger) => Promise<void>;
};

type QueueableSpec<S extends EntrySchema> = {
  readonly name: string;
  readonly schema: S;
  readonly retry?: JobRetry;
};

export class InvalidJobPayload extends Error {
  constructor(job: string) {
    super(`The payload of job ${job} is not valid.`);
    this.name = "InvalidJobPayload";
  }
}

const JOB_NAME = /^[a-z][a-z0-9-]{1,62}$/;

const envelopeSchema = z.strictObject({ correlationId: z.uuid(), data: z.unknown() });

/** The envelope and its data, both checked; null when either is wrong. */
function open<S extends EntrySchema>(schema: S, raw: unknown): JobEnvelope<z.output<S>> | null {
  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) return null;
  const data = parseStrict(schema, envelope.data.data);
  return data.ok ? { correlationId: envelope.data.correlationId, data: data.data } : null;
}

/**
 * A job as the sending side sees it, for code that queues a job the worker runs (the worker
 * defines the same job with its handler through `defineJob`).
 */
export function defineQueueable<S extends EntrySchema>(spec: QueueableSpec<S>): QueueableJob<S> {
  const { name, schema } = spec;
  if (!JOB_NAME.test(name))
    throw new Error(`Job names are lower-case words joined by dashes: ${name}`);
  return {
    name,
    schema,
    retry: spec.retry ?? null,
    envelope: (data, correlationId) => {
      const checked = open(schema, { correlationId, data });
      if (checked === null) throw new InvalidJobPayload(name);
      return checked;
    },
  };
}

export function defineJob<S extends EntrySchema>(
  definition: QueueableSpec<S> & {
    readonly handler: (data: z.output<S>, context: JobContext) => Promise<void>;
  },
): JobDefinition<S> {
  const { name, schema, handler } = definition;
  return {
    ...defineQueueable(definition),
    handle: async (raw, logger) => {
      const checked = open(schema, raw);
      if (checked === null) {
        logger.warn("refused job payload", { job: name, reason: "invalid_input" });
        throw new InvalidJobPayload(name);
      }
      const context = {
        correlationId: checked.correlationId,
        logger: logger.withCorrelationId(checked.correlationId),
      };
      context.logger.debug("job started", { job: name });
      await handler(checked.data, context);
    },
  };
}
