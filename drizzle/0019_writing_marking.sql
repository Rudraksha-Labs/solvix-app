CREATE TABLE "marking_pace" (
	"id" smallint PRIMARY KEY NOT NULL,
	"next_at" timestamp with time zone NOT NULL,
	CONSTRAINT "marking_pace_one_row" CHECK ("marking_pace"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "marking_runs" (
	"marking_id" uuid NOT NULL,
	"ordinal" smallint NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"checklist_version" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"bands" jsonb NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"milliseconds" integer NOT NULL,
	"try" integer NOT NULL,
	CONSTRAINT "marking_runs_ordinal" CHECK ("marking_runs"."ordinal" between 1 and 3),
	CONSTRAINT "marking_runs_milliseconds" CHECK ("marking_runs"."milliseconds" >= 0)
);
--> statement-breakpoint
CREATE TABLE "markings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"attempt_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"place" smallint NOT NULL,
	"task" smallint NOT NULL,
	"depth" text NOT NULL,
	"state" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"last_problem" text,
	"claimed_until" timestamp with time zone,
	"facts" jsonb,
	"bands" jsonb,
	"task_band" real,
	"floor" text,
	"comments" jsonb,
	"finished_at" timestamp with time zone,
	CONSTRAINT "markings_state" CHECK ("markings"."state" in ('waiting', 'done', 'failed')),
	CONSTRAINT "markings_depth" CHECK ("markings"."depth" in ('bands', 'detailed')),
	CONSTRAINT "markings_task" CHECK ("markings"."task" in (1, 2)),
	CONSTRAINT "markings_place" CHECK ("markings"."place" >= 1),
	CONSTRAINT "markings_tries" CHECK ("markings"."tries" >= 0),
	CONSTRAINT "markings_floor" CHECK ("markings"."floor" is null or "markings"."floor" in ('nothing', 'few-words')),
	CONSTRAINT "markings_done" CHECK (("markings"."state" = 'done') = ("markings"."bands" is not null and "markings"."task_band" is not null))
);
--> statement-breakpoint
ALTER TABLE "marking_runs" ADD CONSTRAINT "marking_runs_marking_id_markings_id_fk" FOREIGN KEY ("marking_id") REFERENCES "public"."markings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "marking_runs_marking_ordinal" ON "marking_runs" USING btree ("marking_id","ordinal");--> statement-breakpoint
CREATE UNIQUE INDEX "markings_attempt_place" ON "markings" USING btree ("attempt_id","place");--> statement-breakpoint
CREATE INDEX "markings_state_idx" ON "markings" USING btree ("state","created_at");