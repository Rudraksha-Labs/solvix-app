CREATE TABLE "premium_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"tier_rank" smallint NOT NULL,
	"amount" integer,
	"proof_file_id" uuid NOT NULL,
	"note" text,
	"state" text DEFAULT 'waiting' NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	"cancelled_at" timestamp with time zone,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"reason" text,
	"banner_seen_at" timestamp with time zone,
	CONSTRAINT "premium_requests_paid_tier" CHECK ("premium_requests"."tier_rank" in (1, 2)),
	CONSTRAINT "premium_requests_amount" CHECK ("premium_requests"."amount" is null or "premium_requests"."amount" >= 0),
	CONSTRAINT "premium_requests_kind" CHECK ("premium_requests"."kind" in ('new', 'renewal', 'upgrade')),
	CONSTRAINT "premium_requests_state" CHECK ("premium_requests"."state" in ('waiting', 'approved', 'rejected', 'cancelled')),
	CONSTRAINT "premium_requests_upgrade_to_higher" CHECK ("premium_requests"."kind" <> 'upgrade' or "premium_requests"."tier_rank" = 2)
);
--> statement-breakpoint
CREATE INDEX "premium_requests_student_idx" ON "premium_requests" USING btree ("student_id","sent_at");--> statement-breakpoint
CREATE INDEX "premium_requests_waiting_idx" ON "premium_requests" USING btree ("sent_at") WHERE "premium_requests"."state" = 'waiting';--> statement-breakpoint
CREATE UNIQUE INDEX "premium_requests_one_waiting" ON "premium_requests" USING btree ("student_id") WHERE "premium_requests"."state" = 'waiting';