ALTER TABLE "test_versions" ADD COLUMN "times_taken" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "announced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "test_versions" ADD CONSTRAINT "test_versions_taken" CHECK ("test_versions"."times_taken" >= 0);