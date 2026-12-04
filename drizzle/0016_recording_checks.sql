CREATE TABLE "recording_checks" (
	"source" text NOT NULL,
	"ref" text NOT NULL,
	"state" text NOT NULL,
	"seconds" integer,
	"listed" text,
	"problem" text,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "recording_checks_pk" PRIMARY KEY("source","ref"),
	CONSTRAINT "recording_checks_source" CHECK ("recording_checks"."source" in ('youtube', 'audio')),
	CONSTRAINT "recording_checks_state" CHECK ("recording_checks"."state" in ('plays', 'broken')),
	CONSTRAINT "recording_checks_problem" CHECK (("recording_checks"."state" = 'broken') = ("recording_checks"."problem" is not null)),
	CONSTRAINT "recording_checks_seconds" CHECK (coalesce("recording_checks"."seconds", 0) >= 0)
);
