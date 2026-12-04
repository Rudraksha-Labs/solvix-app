import type { TierShown } from "@/components/ui/tier-badge";
import type { FailedMarking, MarkingMonth, MarkingToRead } from "@/modules/marking";

import type { AiProviderFields } from "../../settings/words";

/**
 * The AI Marking page as the server sends it (ticket 32): each Marking with the Student's name
 * (from Accounts), who read it, and the Tier its Result was given on (names from Settings). The
 * page is for Admins only; nothing here is ever sent to a Student.
 */
export type MarkingShown = MarkingToRead & {
  readonly student: string;
  readonly tier: TierShown;
  /** The name of the Admin who read it, when one has. */
  readonly readBy: string | null;
};

export type FailedShown = FailedMarking & { readonly student: string };

/** One sampled Attempt: its tasks' Markings and the Writing band its Result showed. */
export type SampleShown = {
  readonly attemptId: string;
  readonly student: string;
  readonly title: string;
  readonly markedAt: Date;
  readonly band: number;
  readonly tasks: readonly MarkingShown[];
};

export type ProviderShown = {
  readonly provider: string;
  readonly model: string;
  readonly callsPerMinute: number;
  /** What "Test the connection" sends: the saved provider and model, with the saved key. */
  readonly draft: AiProviderFields;
} | null;

export type AiMarkingShown = {
  readonly now: Date;
  readonly month: MarkingMonth;
  readonly failed: readonly FailedShown[];
  readonly toRead: readonly MarkingShown[];
  readonly read: readonly MarkingShown[];
  readonly sample: readonly SampleShown[];
  readonly provider: ProviderShown;
};
