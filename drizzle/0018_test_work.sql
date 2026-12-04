CREATE TABLE "test_work" (
	"test_id" uuid PRIMARY KEY NOT NULL,
	"content" jsonb NOT NULL,
	"saved_by" uuid NOT NULL,
	"saved_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_work_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"test_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"file_id" uuid NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	CONSTRAINT "test_work_media_name" UNIQUE("test_id","name"),
	CONSTRAINT "test_work_media_kind" CHECK ("test_work_media"."kind" in ('image', 'audio'))
);
--> statement-breakpoint
ALTER TABLE "test_work" ADD CONSTRAINT "test_work_test_id_tests_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."tests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_work_media" ADD CONSTRAINT "test_work_media_test_id_tests_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."tests"("id") ON DELETE cascade ON UPDATE no action;