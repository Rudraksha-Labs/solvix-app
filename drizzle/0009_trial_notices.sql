ALTER TABLE "trials" ADD COLUMN "end_noticed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trials" ADD COLUMN "end_seen_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "trials_consultancy_link_idx" ON "trials" USING btree ("consultancy_link_id");--> statement-breakpoint
CREATE INDEX "trials_end_unnoticed_idx" ON "trials" USING btree ("ends_at") WHERE "trials"."end_noticed_at" is null;