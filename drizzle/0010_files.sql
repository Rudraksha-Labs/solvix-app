CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"state" text NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"declared_type" text,
	"declared_bytes" integer,
	"incoming_key" text,
	"format" text,
	"bytes" integer,
	"stored_key" text,
	"created_at" timestamp with time zone NOT NULL,
	"stored_at" timestamp with time zone,
	"attached_at" timestamp with time zone,
	CONSTRAINT "files_kind" CHECK ("files"."kind" in ('image', 'audio', 'proof', 'screenshot')),
	CONSTRAINT "files_state" CHECK (("files"."state" = 'waiting' and "files"."incoming_key" is not null) or ("files"."state" = 'stored' and "files"."stored_key" is not null and "files"."format" is not null and "files"."bytes" is not null)),
	CONSTRAINT "files_attached_stored" CHECK ("files"."attached_at" is null or "files"."state" = 'stored')
);
--> statement-breakpoint
CREATE INDEX "files_unattached_idx" ON "files" USING btree ("created_at") WHERE "files"."attached_at" is null;