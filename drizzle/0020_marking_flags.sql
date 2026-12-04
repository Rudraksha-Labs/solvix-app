CREATE TABLE "marking_band_changes" (
	"marking_id" uuid PRIMARY KEY NOT NULL,
	"old_band" real NOT NULL,
	"new_band" real NOT NULL,
	"reason" text NOT NULL,
	"admin_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "marking_band_changes_new" CHECK ("marking_band_changes"."new_band" between 0 and 9),
	CONSTRAINT "marking_band_changes_old" CHECK ("marking_band_changes"."old_band" between 0 and 9)
);
--> statement-breakpoint
CREATE TABLE "marking_samples" (
	"day" text NOT NULL,
	"attempt_id" uuid NOT NULL,
	"drawn_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "markings" DROP CONSTRAINT "markings_state";--> statement-breakpoint
ALTER TABLE "markings" DROP CONSTRAINT "markings_done";--> statement-breakpoint
ALTER TABLE "markings" ADD COLUMN "disagreed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "markings" ADD COLUMN "out_of_line" jsonb;--> statement-breakpoint
ALTER TABLE "markings" ADD COLUMN "read_state" text;--> statement-breakpoint
ALTER TABLE "markings" ADD COLUMN "read_by" uuid;--> statement-breakpoint
ALTER TABLE "markings" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "marking_band_changes" ADD CONSTRAINT "marking_band_changes_marking_id_markings_id_fk" FOREIGN KEY ("marking_id") REFERENCES "public"."markings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "marking_samples_day_attempt" ON "marking_samples" USING btree ("day","attempt_id");--> statement-breakpoint
ALTER TABLE "markings" ADD CONSTRAINT "markings_read" CHECK ("markings"."read_state" is null or ("markings"."read_state" in ('kept', 'changed') and "markings"."read_by" is not null and "markings"."read_at" is not null));--> statement-breakpoint
ALTER TABLE "markings" ADD CONSTRAINT "markings_state" CHECK ("markings"."state" in ('waiting', 'marked', 'done', 'failed'));--> statement-breakpoint
ALTER TABLE "markings" ADD CONSTRAINT "markings_done" CHECK (("markings"."state" in ('marked', 'done')) = ("markings"."bands" is not null and "markings"."task_band" is not null));