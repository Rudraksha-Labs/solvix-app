CREATE TABLE "attempt_answers" (
	"attempt_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"value" text NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	CONSTRAINT "attempt_answers_pk" PRIMARY KEY("attempt_id","number"),
	CONSTRAINT "attempt_answers_value" CHECK (char_length("attempt_answers"."value") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"student_id" uuid NOT NULL,
	"test_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"module" text NOT NULL,
	"kind" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"seconds" integer NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone,
	"submitted_by" text,
	"entitlement" jsonb NOT NULL,
	CONSTRAINT "attempts_seconds" CHECK ("attempts"."seconds" > 0),
	CONSTRAINT "attempts_kind" CHECK ("attempts"."kind" in ('express', 'module')),
	CONSTRAINT "attempts_submitted" CHECK (("attempts"."submitted_at" is null) = ("attempts"."submitted_by" is null)),
	CONSTRAINT "attempts_submitted_by" CHECK ("attempts"."submitted_by" in ('student', 'clock'))
);
--> statement-breakpoint
ALTER TABLE "attempt_answers" ADD CONSTRAINT "attempt_answers_attempt_id_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attempts_one_in_progress" ON "attempts" USING btree ("student_id") WHERE "attempts"."submitted_at" is null;--> statement-breakpoint
CREATE INDEX "attempts_student_idx" ON "attempts" USING btree ("student_id","started_at");--> statement-breakpoint
CREATE INDEX "attempts_due_idx" ON "attempts" USING btree ("deadline") WHERE "attempts"."submitted_at" is null;