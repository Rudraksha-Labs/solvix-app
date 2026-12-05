ALTER TABLE "premium_periods" ADD COLUMN "reminder_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "premium_periods" ADD COLUMN "end_noticed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "premium_periods_end_unnoticed_idx" ON "premium_periods" USING btree ("ends_at") WHERE "premium_periods"."end_noticed_at" is null;--> statement-breakpoint
-- Periods that stopped covering before this ships are counted as told, so nobody is emailed late.
UPDATE "premium_periods" SET "end_noticed_at" = now() WHERE least("ends_at", coalesce("ended_early_at", "ends_at")) <= now();
