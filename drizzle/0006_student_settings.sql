CREATE TYPE "public"."theme" AS ENUM('light', 'dark');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "goal_target_band" real;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "goal_exam_date" date;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "theme" "theme";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "animations" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_new_tests" boolean DEFAULT false NOT NULL;