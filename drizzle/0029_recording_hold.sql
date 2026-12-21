ALTER TABLE "attempts" ADD COLUMN "recording_held_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "recording_held_part" integer;