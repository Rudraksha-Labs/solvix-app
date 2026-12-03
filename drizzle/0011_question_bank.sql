CREATE TABLE "test_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"imported_by" uuid NOT NULL,
	"imported_at" timestamp with time zone NOT NULL,
	"source_name" text NOT NULL,
	"accepted" integer NOT NULL,
	"drafts" integer NOT NULL,
	"refused" integer NOT NULL,
	"report" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "test_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"file_id" uuid NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	CONSTRAINT "test_media_name" UNIQUE("version_id","name"),
	CONSTRAINT "test_media_kind" CHECK ("test_media"."kind" in ('image', 'audio'))
);
--> statement-breakpoint
CREATE TABLE "test_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"test_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "test_versions_number" UNIQUE("test_id","number")
);
--> statement-breakpoint
CREATE TABLE "tests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"module" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"state" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "tests_module" CHECK ("tests"."module" in ('reading', 'listening', 'writing', 'speaking')),
	CONSTRAINT "tests_kind" CHECK ("tests"."kind" in ('express', 'module')),
	CONSTRAINT "tests_state" CHECK ("tests"."state" in ('draft', 'published', 'hidden'))
);
--> statement-breakpoint
ALTER TABLE "test_media" ADD CONSTRAINT "test_media_version_id_test_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."test_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_versions" ADD CONSTRAINT "test_versions_test_id_tests_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."tests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "test_imports_at_idx" ON "test_imports" USING btree ("imported_at");--> statement-breakpoint
CREATE INDEX "tests_list_idx" ON "tests" USING btree ("created_at");