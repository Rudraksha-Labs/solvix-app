CREATE TYPE "public"."mock_kind" AS ENUM('express', 'module', 'full');--> statement-breakpoint
CREATE TABLE "allowance_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"month" text NOT NULL,
	"kind" "mock_kind" NOT NULL,
	"amount" integer NOT NULL,
	"admin_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "allowance_grants_amount" CHECK ("allowance_grants"."amount" > 0),
	CONSTRAINT "allowance_grants_month_shape" CHECK ("allowance_grants"."month" ~ '^[0-9]{4}-[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "allowance_uses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"month" text NOT NULL,
	"kind" "mock_kind" NOT NULL,
	"attempt_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "allowance_uses_attempt_key" UNIQUE("attempt_id"),
	CONSTRAINT "allowance_uses_month_shape" CHECK ("allowance_uses"."month" ~ '^[0-9]{4}-[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "premium_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"tier_rank" smallint NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_by" uuid NOT NULL,
	"request_id" uuid,
	"ended_early_at" timestamp with time zone,
	"ended_early_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "premium_periods_paid_tier" CHECK ("premium_periods"."tier_rank" in (1, 2)),
	CONSTRAINT "premium_periods_order" CHECK ("premium_periods"."ends_at" > "premium_periods"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "trials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"tier_rank" smallint NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"consultancy_link_id" uuid,
	"started_by" uuid,
	"reason" text,
	"ended_early_at" timestamp with time zone,
	"ended_early_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trials_student_key" UNIQUE("student_id"),
	CONSTRAINT "trials_paid_tier" CHECK ("trials"."tier_rank" in (1, 2)),
	CONSTRAINT "trials_order" CHECK ("trials"."ends_at" > "trials"."starts_at")
);
--> statement-breakpoint
CREATE INDEX "allowance_grants_student_month_idx" ON "allowance_grants" USING btree ("student_id","month");--> statement-breakpoint
CREATE INDEX "allowance_uses_student_month_idx" ON "allowance_uses" USING btree ("student_id","month");--> statement-breakpoint
CREATE INDEX "premium_periods_student_idx" ON "premium_periods" USING btree ("student_id","starts_at");