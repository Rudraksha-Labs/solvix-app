ALTER TABLE "attempts" ADD COLUMN "recording_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "recording_part" integer;--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "recording_seconds" double precision;--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "recording_ended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_recording_place" CHECK (("attempts"."recording_part" is null) = ("attempts"."recording_seconds" is null) and coalesce("attempts"."recording_part", 0) >= 0 and coalesce("attempts"."recording_seconds", 0) >= 0);